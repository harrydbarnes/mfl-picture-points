#!/usr/bin/env python3
"""Generate Mystic Ball end-of-season MFL projections from official data and inputs."""
from __future__ import annotations

import datetime as dt
import json
import math
import os
import re
import sys
import tempfile
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'

BOX_START = dt.date(2026, 10, 2)
SEASON_END = dt.date(2027, 3, 14)
METACRITIC_DATE = dt.date(2027, 1, 4)
LETTERBOXD_DATE = dt.date(2027, 3, 1)

BOX_LIMITS = [
    (25, 10),
    (50, 15),
    (75, 15),
    (100, 20),
    (125, 15),
    (150, 15),
    (175, 15),
    (200, 25),
]
NO1_WEEKEND_BONUS = 20

AWARD_TIERS: dict[str, tuple[int, int]] = {
    'major-contender': (220, 320),
    'tech-and-bp-contender': (250, 350),
    'animated-intl': (80, 110),
    'craft-tech': (25, 55),
    'non-contender': (0, 10),
}

# Broad weights: Dec 15%, Golden Globes 15%, BAFTA & Guilds 30%, Oscars 40%
AWARD_SCHEDULE: list[tuple[str, str, float, str]] = [
    ('pga-documentary-nomination', '2026-12-08', 0.02, 'december'),
    ('oscar-shortlists', '2026-12-15', 0.06, 'december'),
    ('nsfc-win', '2027-01-02', 0.03, 'december'),
    ('critics-choice-win', '2027-01-03', 0.04, 'december'),
    ('golden-globes-nomination', '2026-12-07', 0.05, 'globes'),
    ('golden-globes-win', '2027-01-10', 0.10, 'globes'),
    ('actor-nomination', '2027-01-06', 0.04, 'guilds-bafta'),
    ('dga-nomination', '2027-01-07', 0.02, 'guilds-bafta'),
    ('pga-nomination', '2027-01-08', 0.02, 'guilds-bafta'),
    ('wga-nomination', '2027-01-08', 0.02, 'guilds-bafta'),
    ('aarp-win', '2027-01-09', 0.01, 'guilds-bafta'),
    ('bafta-nomination', '2027-01-19', 0.06, 'guilds-bafta'),
    ('dga-win', '2027-01-30', 0.03, 'guilds-bafta'),
    ('wga-win', '2027-02-13', 0.02, 'guilds-bafta'),
    ('bafta-win', '2027-02-21', 0.04, 'guilds-bafta'),
    ('pga-win', '2027-02-27', 0.02, 'guilds-bafta'),
    ('actor-win', '2027-02-28', 0.02, 'guilds-bafta'),
    ('oscars-nomination', '2027-01-21', 0.18, 'oscars'),
    ('independent-spirit-win', '2027-03-06', 0.02, 'oscars'),
    ('oscars-win', '2027-03-14', 0.20, 'oscars'),
]

CONFIDENCE_SPREADS = {
    'high': 0.10,
    'medium': 0.18,
    'low': 0.28,
}

TIER_PRECURSOR_BASELINES = {
    'major-contender': 120,
    'tech-and-bp-contender': 90,
    'animated-intl': 35,
    'craft-tech': 25,
    'non-contender': 5,
}


def norm(text: str) -> str:
    return re.sub(
        r'[^a-z0-9]+',
        '',
        unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode().lower(),
    )


def load_json(path: Path, default: Any) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding='utf-8'))


def parse_date(value: str | None) -> dt.date | None:
    if not value:
        return None
    s = value.strip()
    try:
        return dt.date.fromisoformat(s[:10])
    except ValueError:
        pass
    for fmt in ('%B %d, %Y', '%b %d, %Y', '%d %b %Y', '%d %B %Y'):
        try:
            return dt.datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def metacritic_points(score: int | float) -> int:
    value = float(score)
    for upper, pts in [
        (19, -10),
        (39, -5),
        (49, 0),
        (59, 10),
        (69, 20),
        (79, 40),
        (89, 70),
        (100, 100),
    ]:
        if value <= upper:
            return pts
    return 100


def letterboxd_points(score: float) -> int:
    value = float(score)
    for upper, pts in [
        (1.0, -10),
        (2.0, -5),
        (2.5, 0),
        (3.0, 10),
        (3.5, 40),
        (4.0, 70),
        (5.01, 100),
    ]:
        if value < upper:
            return pts
    return 100


def milestone_bonus(gross_millions: float) -> int:
    return sum(pts for threshold, pts in BOX_LIMITS if gross_millions > threshold)


def box_score_from_gross(gross_millions: float, no1_weekends: int = 0) -> int:
    if gross_millions <= 0 and no1_weekends <= 0:
        return 0
    return int(math.floor(max(0.0, gross_millions))) + milestone_bonus(gross_millions) + NO1_WEEKEND_BONUS * max(0, no1_weekends)


def theatrical_curve_fraction(days_in_release: int, release_date: dt.date | None = None) -> float:
    if days_in_release <= 0:
        return 0.0
    if days_in_release >= 84:
        return 1.0
    # December holiday releases enjoy slightly longer theatrical legs.
    tau = 22.0 if (release_date and release_date.month == 12) else 18.0
    return min(1.0, 1.0 - math.exp(-days_in_release / tau))


def determine_release_date(
    film: str,
    cfg: dict[str, Any],
    bom_entry: dict[str, Any] | None,
) -> dt.date | None:
    if cfg.get('releaseDate'):
        d = parse_date(cfg['releaseDate'])
        if d is not None:
            return d
    if bom_entry and bom_entry.get('releaseDate'):
        return parse_date(bom_entry['releaseDate'])
    return None


def compute_banked_box_office(
    film: str,
    cfg: dict[str, Any],
    bom_entry: dict[str, Any] | None,
    base_entry: dict[str, Any] | None,
    release_date: dt.date | None,
    today: dt.date,
) -> dict[str, Any]:
    """Resolve banked box office strictly via the approved hierarchy, never inferring from official total."""
    is_streaming = bool(cfg.get('isStreamingOnly', False))
    proj_gross_m = float(cfg.get('projectedDomesticMillions') or 0.0)

    # 1. Manual override
    if cfg.get('bankedBoxOfficeOverride') is not None:
        pts = int(cfg['bankedBoxOfficeOverride'])
        gross_m = cfg.get('bankedGrossMillionsOverride')
        if gross_m is None:
            # Approximate gross if only points override is supplied
            gross_m = float(bom_entry['gross'] / 1_000_000) if (bom_entry and bom_entry.get('gross') is not None) else float(pts)
        no1 = int(cfg.get('bankedNo1WeekendsOverride') or (bom_entry.get('weeksAtNumberOne', 0) if bom_entry else 0))
        milestones = milestone_bonus(float(gross_m))
        return {
            'bankedPoints': pts,
            'bankedGrossM': float(gross_m),
            'bankedMilestones': milestones,
            'bankedNo1Weekends': no1,
            'source': 'override',
            'status': 'verified',
        }

    # Check season eligibility before checking fallback zeros
    if is_streaming:
        return {
            'bankedPoints': 0,
            'bankedGrossM': 0.0,
            'bankedMilestones': 0,
            'bankedNo1Weekends': 0,
            'source': 'streaming',
            'status': 'ineligible',
        }
    if release_date is not None and release_date < BOX_START:
        return {
            'bankedPoints': 0,
            'bankedGrossM': 0.0,
            'bankedMilestones': 0,
            'bankedNo1Weekends': 0,
            'source': 'pre-season',
            'status': 'ineligible',
        }

    # 2. Box Office Mojo snapshot
    if bom_entry is not None and bom_entry.get('score') is not None:
        gross_m = float(bom_entry.get('gross') or 0) / 1_000_000.0
        no1 = int(bom_entry.get('weeksAtNumberOne') or 0)
        return {
            'bankedPoints': int(bom_entry['score']),
            'bankedGrossM': gross_m,
            'bankedMilestones': milestone_bonus(gross_m),
            'bankedNo1Weekends': no1,
            'source': 'boxoffice',
            'status': 'verified',
        }

    # 3. Baseline snapshot where an identifiable boxOffice breakdown exists
    if base_entry is not None and isinstance(base_entry.get('boxOffice'), (int, float)):
        pts = int(base_entry['boxOffice'])
        bonuses = base_entry.get('boxBonuses') or []
        no1_pts = sum(int(b.get('points', 0)) for b in bonuses if 'no. 1' in str(b.get('label', '')).lower())
        milestone_pts = sum(int(b.get('points', 0)) for b in bonuses if 'no. 1' not in str(b.get('label', '')).lower())
        gross_pts = max(0, pts - no1_pts - milestone_pts)
        # If baseline has boxOfficeAlternatives with gross, prefer that gross_m
        alts = base_entry.get('boxOfficeAlternatives') or []
        gross_m = float(gross_pts)
        if alts and alts[0].get('gross'):
            gross_m = float(alts[0]['gross']) / 1_000_000.0
            milestone_pts = milestone_bonus(gross_m)
        return {
            'bankedPoints': pts,
            'bankedGrossM': gross_m,
            'bankedMilestones': milestone_pts,
            'bankedNo1Weekends': no1_pts // NO1_WEEKEND_BONUS,
            'source': 'baseline',
            'status': 'verified',
        }

    # 4. Zero for confirmed unreleased films
    if release_date is not None and release_date > today:
        return {
            'bankedPoints': 0,
            'bankedGrossM': 0.0,
            'bankedMilestones': 0,
            'bankedNo1Weekends': 0,
            'source': 'unreleased',
            'status': 'unreleased',
        }

    # Unknown/unscheduled release date -> do not flag as unverified released box office
    if release_date is None or proj_gross_m <= 0:
        return {
            'bankedPoints': 0,
            'bankedGrossM': 0.0,
            'bankedMilestones': 0,
            'bankedNo1Weekends': 0,
            'source': 'unscheduled' if release_date is None else 'zero-box-office',
            'status': 'unscheduled' if release_date is None else 'verified',
        }

    # Released on/after Oct 2 with theatrical projection, but missing from BOM and baseline -> unverified
    return {
        'bankedPoints': 0,
        'bankedGrossM': 0.0,
        'bankedMilestones': 0,
        'bankedNo1Weekends': 0,
        'source': 'unverified',
        'status': 'unverified',
    }


def compute_remaining_box_office(
    cfg: dict[str, Any],
    banked: dict[str, Any],
    release_date: dt.date | None,
    today: dt.date,
    season_end: dt.date = SEASON_END,
    as_of_date: dt.date | None = None,
) -> tuple[int, float]:
    """Return (projected_remaining_box_office_pts, projected_final_gross_m) without double-counting."""
    if banked['status'] == 'ineligible' or bool(cfg.get('isStreamingOnly', False)):
        return 0, 0.0
    if release_date is not None and release_date < BOX_START:
        return 0, 0.0
    if today >= season_end:
        return 0, banked['bankedGrossM']

    proj_gross_m = max(0.0, float(cfg.get('projectedDomesticMillions') or 0.0))
    if proj_gross_m <= 0.0 and banked['bankedGrossM'] <= 0.0:
        return 0, 0.0

    banked_gross_m = float(banked['bankedGrossM'])
    banked_milestones = int(banked['bankedMilestones'])
    banked_no1 = int(banked['bankedNo1Weekends'])
    obs_date = min(today, as_of_date) if as_of_date is not None else today

    if release_date is None:
        # Unscheduled film: conservative remaining theatrical potential
        final_gross_m = max(banked_gross_m, proj_gross_m)
    elif release_date > today:
        avail_days = max(0, (season_end - release_date).days)
        cap_frac = theatrical_curve_fraction(avail_days, release_date)
        final_gross_m = max(banked_gross_m, proj_gross_m * cap_frac)
    else:
        days_elapsed = max(0, (obs_date - release_date).days)
        days_through_end = max(0, (season_end - release_date).days)
        end_frac = theatrical_curve_fraction(days_through_end, release_date)
        if banked['status'] == 'unverified':
            elapsed_frac = theatrical_curve_fraction(max(0, (today - release_date).days), release_date)
            rem_frac = max(0.0, end_frac - elapsed_frac)
            final_gross_m = proj_gross_m * rem_frac
        else:
            # Anchor pace to the actual box-office asOf date; front-loaded blockbusters (>= $150m)
            # earn a higher share early and use a tighter cap (1.35x vs 2.0x preseason).
            is_dec = bool(release_date.month == 12)
            if proj_gross_m >= 150.0:
                tau = 15.0 if is_dec else 14.0
                cap_mult = 1.35
            else:
                tau = 22.0 if is_dec else 18.0
                cap_mult = 2.0
            curve_fn = lambda d: 0.0 if d <= 0 else (1.0 if d >= 84 else min(1.0, 1.0 - math.exp(-d / tau)))
            ef = curve_fn(days_elapsed)
            end_f = curve_fn(days_through_end)
            if banked_gross_m > 0 and ef > 0.05 and end_f > ef:
                pace_final_m = banked_gross_m / ef
                pace_cap = max(banked_gross_m, proj_gross_m * cap_mult) if proj_gross_m > 0 else banked_gross_m * 1.5
                pace_final_m = min(pace_final_m, pace_cap)
                blend_w = min(0.55, ef * 0.75) if days_elapsed >= 7 else 0.25
                blended_total_m = (
                    blend_w * pace_final_m + (1.0 - blend_w) * proj_gross_m
                    if proj_gross_m > 0
                    else pace_final_m
                )
                target_by_end_m = blended_total_m * end_f
            else:
                target_by_end_m = proj_gross_m * end_f
            final_gross_m = max(banked_gross_m, target_by_end_m)

    # Gross points (1 pt per $1M integer floor, delta never negative)
    if banked['status'] == 'unverified':
        end_total_m = proj_gross_m * theatrical_curve_fraction(max(0, (season_end - release_date).days), release_date) if release_date else proj_gross_m
        elapsed_m = proj_gross_m * theatrical_curve_fraction(max(0, (today - release_date).days), release_date) if release_date else 0.0
        remaining_gross_pts = int(math.floor(final_gross_m))
        remaining_milestones = max(0, milestone_bonus(end_total_m) - milestone_bonus(elapsed_m))
        display_final_gross_m = end_total_m
    else:
        remaining_gross_pts = max(0, int(math.floor(final_gross_m)) - int(math.floor(banked_gross_m)))
        remaining_milestones = max(0, milestone_bonus(final_gross_m) - banked_milestones)
        display_final_gross_m = final_gross_m

    proj_no1_total = max(0, int(cfg.get('projectedNo1Weekends') or 0))
    remaining_no1 = max(0, proj_no1_total - banked_no1)
    if release_date is not None and release_date <= today and (today - release_date).days >= 35 and banked_no1 == 0:
        remaining_no1 = 0

    total_remaining = remaining_gross_pts + remaining_milestones + remaining_no1 * NO1_WEEKEND_BONUS
    return total_remaining, round(display_final_gross_m, 2)


def compute_awards_projection(
    film: str,
    cfg: dict[str, Any],
    observed_awards_pts: int,
    future_events_by_id: dict[str, dict[str, Any]],
    today: dt.date,
    leaderboard_date: dt.date | None,
) -> dict[str, Any]:
    """Compute remaining awards upside with event-level decay, pending replacement, and season momentum."""
    tier = cfg.get('awardsTier', 'non-contender')
    if tier not in AWARD_TIERS:
        tier = 'non-contender'
    low, high = AWARD_TIERS[tier]

    weight = cfg.get('awardsWeight')
    if weight is None:
        weight = 0.5
    weight = max(0.0, min(1.0, float(weight)))
    base_pool = low + weight * (high - low)

    # Dynamic performance momentum based on observed wins & outperformance vs tier expectations
    tier_expectations = {
        'major-contender': 240,
        'tech-and-bp-contender': 130,
        'animated-intl': 70,
        'craft-tech': 65,
        'non-contender': 15,
    }
    baseline_expected = tier_expectations[tier]
    momentum = 1.0
    momentum_note = 'On tier expectations'

    gg_nom_resolved = ('golden-globes-nomination' in future_events_by_id) or (today > dt.date(2026, 12, 7))
    gg_nom_pts = 0
    if 'golden-globes-nomination' in future_events_by_id:
        gg_nom_pts = sum(
            int(r.get('points', 0))
            for r in future_events_by_id['golden-globes-nomination'].get('results', [])
            if norm(r.get('film', '')) == norm(film)
        )

    major_win_pts = sum(
        int(r.get('points', 0))
        for ev_id, ev in future_events_by_id.items()
        if ev_id.endswith('-win')
        for r in ev.get('results', [])
        if norm(r.get('film', '')) == norm(film)
    )

    if major_win_pts > 0 or observed_awards_pts > baseline_expected * 1.25:
        over_ratio = max(0.0, (observed_awards_pts - baseline_expected) / max(40.0, baseline_expected))
        win_boost = min(0.12, major_win_pts / 150.0) if major_win_pts > 0 else 0.0
        momentum = min(1.25, round(1.0 + 0.14 * over_ratio + win_boost, 3))
        if momentum > 1.005:
            momentum_note = f'Boosted (+{round((momentum - 1.0) * 100)}%) by strong season results ({observed_awards_pts} pts)'
    elif tier in ('major-contender', 'tech-and-bp-contender') and gg_nom_resolved and gg_nom_pts == 0 and observed_awards_pts < 40:
        momentum = 0.85
        momentum_note = 'Trimmed (-15%) after quiet Golden Globes nominations'
    elif tier == 'non-contender' and observed_awards_pts >= 25:
        base_pool = max(base_pool, 20.0)
        momentum = 1.15
        momentum_note = f'Upgraded slightly on unexpected precursor traction ({observed_awards_pts} pts)'

    # Check if Oscar nominations already resolved with 0 nominations for this film
    oscar_noms_resolved = False
    oscar_noms_count = 0
    if 'oscars-nomination' in future_events_by_id:
        oscar_noms_resolved = True
        oscar_noms_count = sum(
            1 for r in future_events_by_id['oscars-nomination'].get('results', [])
            if norm(r.get('film', '')) == norm(film)
        )
    elif today > dt.date(2027, 1, 21):
        oscar_noms_resolved = True

    # Nomination-weighted awards scaling once major nomination slates resolve
    if oscar_noms_resolved and oscar_noms_count > 0:
        nom_factor = max(0.75, min(1.35, 0.70 + 0.08 * oscar_noms_count))
        momentum = round(max(0.75, min(1.35, momentum * 0.5 + nom_factor * 0.5)), 3)
        momentum_note = f'Nomination-weighted ({oscar_noms_count} Oscar nom{"s" if oscar_noms_count != 1 else ""})'
    else:
        major_nom_counts = [
            sum(
                1 for r in future_events_by_id[ev_id].get('results', [])
                if norm(r.get('film', '')) == norm(film)
            )
            for ev_id in ('bafta-nomination', 'golden-globes-nomination')
            if ev_id in future_events_by_id
        ]
        if major_nom_counts:
            peak_noms = max(major_nom_counts)
            if peak_noms >= 5:
                momentum = round(min(1.30, max(momentum, 1.0 + 0.04 * (peak_noms - 3))), 3)
                momentum_note = f'Boosted by {peak_noms} major nominations'
            elif peak_noms == 0 and tier in ('major-contender', 'tech-and-bp-contender'):
                momentum = round(min(momentum, 0.85), 3)

    remaining_weight = 0.0
    pending_confirmed_pts = 0
    resolved_ids: list[str] = []
    upcoming_ids: list[str] = []

    for event_id, date_str, ev_weight, _period in AWARD_SCHEDULE:
        ev_date = dt.date.fromisoformat(date_str)
        ev_data = future_events_by_id.get(event_id)

        if ev_data is not None:
            # Results exist in future_awards.json: never project this event weight again.
            resolved_ids.append(event_id)
            if leaderboard_date is None or ev_date > leaderboard_date:
                # Results announced after current leaderboard snapshot -> add actual unbanked points directly
                film_ev_pts = sum(
                    int(r.get('points', 0))
                    for r in ev_data.get('results', [])
                    if norm(r.get('film', '')) == norm(film)
                )
                pending_confirmed_pts += film_ev_pts
            continue

        if today > ev_date:
            # Ceremony date has passed -> decay out of remaining opportunities
            resolved_ids.append(event_id)
            continue

        if event_id == 'oscars-win' and oscar_noms_resolved and oscar_noms_count == 0:
            # Cannot win Oscars without any Oscar nominations
            resolved_ids.append(event_id)
            continue

        upcoming_ids.append(event_id)
        remaining_weight += ev_weight

    projected_future = round(base_pool * momentum * remaining_weight)
    total_remaining_awards = max(0, projected_future + pending_confirmed_pts)

    return {
        'tier': tier,
        'awardsWeight': weight,
        'basePool': round(base_pool, 1),
        'momentumFactor': momentum,
        'momentumNote': momentum_note,
        'remainingWeight': round(remaining_weight, 4),
        'pendingConfirmedAwards': pending_confirmed_pts,
        'projectedRemainingAwards': total_remaining_awards,
        'resolvedEvents': resolved_ids,
        'upcomingEvents': upcoming_ids,
    }


def compute_reception_projection(
    film: str,
    cfg: dict[str, Any],
    rating_events: dict[str, dict[str, dict[str, Any]]],
    today: dt.date,
    leaderboard_date: dt.date | None,
) -> dict[str, Any]:
    """Resolve Metacritic (4 Jan) and Letterboxd (1 Mar) banking status and remaining points."""
    # Metacritic
    meta_snap = rating_events.get('critical', {}).get(norm(film))
    if cfg.get('metacriticBanked') is not None:
        meta_banked = bool(cfg['metacriticBanked'])
    elif meta_snap is not None and leaderboard_date is not None and leaderboard_date >= METACRITIC_DATE:
        meta_banked = True
    elif today > METACRITIC_DATE + dt.timedelta(days=1) and (leaderboard_date is None or leaderboard_date >= METACRITIC_DATE):
        meta_banked = True
    elif today > METACRITIC_DATE + dt.timedelta(days=7):
        meta_banked = True
    else:
        meta_banked = False

    if meta_banked:
        rem_meta = 0
    elif meta_snap is not None:
        rem_meta = int(meta_snap['points'])
    elif cfg.get('projectedMetacriticPoints') is not None:
        rem_meta = int(cfg['projectedMetacriticPoints'])
    elif cfg.get('currentMetascore') is not None:
        rem_meta = metacritic_points(cfg['currentMetascore'])
    else:
        rem_meta = 0

    # Letterboxd
    lb_snap = rating_events.get('audience', {}).get(norm(film))
    if cfg.get('letterboxdBanked') is not None:
        lb_banked = bool(cfg['letterboxdBanked'])
    elif lb_snap is not None and leaderboard_date is not None and leaderboard_date >= LETTERBOXD_DATE:
        lb_banked = True
    elif today > LETTERBOXD_DATE + dt.timedelta(days=1) and (leaderboard_date is None or leaderboard_date >= LETTERBOXD_DATE):
        lb_banked = True
    elif today > LETTERBOXD_DATE + dt.timedelta(days=7):
        lb_banked = True
    else:
        lb_banked = False

    if lb_banked:
        rem_lb = 0
    elif lb_snap is not None:
        rem_lb = int(lb_snap['points'])
    elif cfg.get('projectedLetterboxdPoints') is not None:
        rem_lb = int(cfg['projectedLetterboxdPoints'])
    elif cfg.get('currentLetterboxd') is not None:
        rem_lb = letterboxd_points(cfg['currentLetterboxd'])
    else:
        rem_lb = 0

    ratings_watch: list[dict[str, Any]] = []
    cliff_up = 0
    cliff_down = 0

    meta_score = (
        float(meta_snap['score'])
        if (meta_snap is not None and meta_snap.get('score') is not None)
        else (float(cfg['currentMetascore']) if cfg.get('currentMetascore') is not None else None)
    )
    if not meta_banked and meta_score is not None:
        cur_pts = metacritic_points(meta_score)
        for boundary in (19, 39, 49, 59, 69, 79, 89):
            if boundary - 1 <= meta_score <= boundary:
                up_pts = metacritic_points(boundary + 1) - cur_pts
                cliff_up += max(0, up_pts)
                ratings_watch.append({
                    'source': 'Metacritic',
                    'current': round(meta_score, 1),
                    'boundary': boundary + 1,
                    'direction': 'up',
                    'delta': up_pts,
                    'lockDate': METACRITIC_DATE.isoformat(),
                })
                break
            if boundary + 1 <= meta_score <= boundary + 2:
                down_pts = cur_pts - metacritic_points(boundary)
                cliff_down += max(0, down_pts)
                ratings_watch.append({
                    'source': 'Metacritic',
                    'current': round(meta_score, 1),
                    'boundary': boundary,
                    'direction': 'down',
                    'delta': -down_pts,
                    'lockDate': METACRITIC_DATE.isoformat(),
                })
                break

    lb_score = (
        float(lb_snap['score'])
        if (lb_snap is not None and lb_snap.get('score') is not None)
        else (float(cfg['currentLetterboxd']) if cfg.get('currentLetterboxd') is not None else None)
    )
    if not lb_banked and lb_score is not None:
        cur_pts = letterboxd_points(lb_score)
        for boundary in (1.0, 2.0, 2.5, 3.0, 3.5, 4.0):
            if boundary - 0.10 <= lb_score < boundary:
                up_pts = letterboxd_points(boundary + 0.01) - cur_pts
                cliff_up += max(0, up_pts)
                ratings_watch.append({
                    'source': 'Letterboxd',
                    'current': round(lb_score, 2),
                    'boundary': boundary,
                    'direction': 'up',
                    'delta': up_pts,
                    'lockDate': LETTERBOXD_DATE.isoformat(),
                })
                break
            if boundary <= lb_score <= boundary + 0.10:
                down_pts = cur_pts - letterboxd_points(boundary - 0.01)
                cliff_down += max(0, down_pts)
                ratings_watch.append({
                    'source': 'Letterboxd',
                    'current': round(lb_score, 2),
                    'boundary': boundary,
                    'direction': 'down',
                    'delta': -down_pts,
                    'lockDate': LETTERBOXD_DATE.isoformat(),
                })
                break

    return {
        'metacriticBanked': meta_banked,
        'letterboxdBanked': lb_banked,
        'projectedRemainingMetacritic': rem_meta,
        'projectedRemainingLetterboxd': rem_lb,
        'projectedRemainingReception': rem_meta + rem_lb,
        'ratingsWatch': ratings_watch,
        'cliffUp': cliff_up,
        'cliffDown': cliff_down,
    }


def release_window_tag(release_date: dt.date | None) -> str | None:
    if release_date is None or release_date < BOX_START:
        return None
    if release_date >= dt.date(2026, 12, 11) and release_date <= dt.date(2026, 12, 31):
        return 'dec-holiday'
    return f'{release_date.year}-{release_date.month:02d}'


def awards_group_tag(tier: str) -> str | None:
    if tier in ('major-contender', 'tech-and-bp-contender'):
        return 'oscars-bp'
    if tier == 'animated-intl':
        return 'animated-intl'
    return None


def build_predictions(
    scores_data: dict[str, Any],
    inputs_data: dict[str, Any],
    boxoffice_data: dict[str, Any],
    baseline_data: dict[str, Any],
    critics_data: list[dict[str, Any]],
    future_data: dict[str, Any],
    ratings_data: dict[str, Any],
    today: dt.date | None = None,
    now_iso: str | None = None,
) -> dict[str, Any]:
    today = today or dt.datetime.now(dt.timezone.utc).date()
    now_iso = now_iso or dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    season_end = parse_date(inputs_data.get('seasonEnd')) or SEASON_END

    official_scores: dict[str, int] = scores_data.get('scores') or {}
    if not official_scores:
        raise ValueError('scores.json contains no film scores')

    leaderboard_date = parse_date(scores_data.get('leaderboardUpdated'))

    # Index auxiliary datasets by normalized film title
    bom_by_norm = {norm(k): v for k, v in (boxoffice_data.get('films') or {}).items()}
    base_by_norm = {norm(k): v for k, v in (baseline_data.get('films') or {}).items()}

    critics_pts_by_norm: dict[str, int] = {}
    for row in critics_data or []:
        k = norm(row.get('film', ''))
        critics_pts_by_norm[k] = critics_pts_by_norm.get(k, 0) + int(row.get('points', 0))

    future_events_by_id: dict[str, dict[str, Any]] = {
        ev['id']: ev for ev in (future_data.get('events') or []) if ev.get('id')
    }
    future_pts_by_norm: dict[str, int] = {}
    for ev in (future_data.get('events') or []):
        for r in ev.get('results') or []:
            k = norm(r.get('film', ''))
            future_pts_by_norm[k] = future_pts_by_norm.get(k, 0) + int(r.get('points', 0))

    rating_events: dict[str, dict[str, dict[str, Any]]] = {'critical': {}, 'audience': {}}
    for ev in (ratings_data.get('events') or []):
        kind = ev.get('type')
        if kind in rating_events:
            for r in ev.get('results') or []:
                rating_events[kind][norm(r.get('film', ''))] = r

    input_films: dict[str, dict[str, Any]] = inputs_data.get('films') or {}
    input_by_norm = {norm(k): v for k, v in input_films.items()}

    films_out: dict[str, dict[str, Any]] = {}
    unverified_count = 0

    for film, official_pts in sorted(official_scores.items()):
        nkey = norm(film)
        cfg = input_films.get(film) or input_by_norm.get(nkey) or {}
        bom_entry = (boxoffice_data.get('films') or {}).get(film) or bom_by_norm.get(nkey)
        base_entry = (baseline_data.get('films') or {}).get(film) or base_by_norm.get(nkey)

        release_date = determine_release_date(film, cfg, bom_entry)

        # Observed awards across baseline + critics + future_awards
        base_aw = int(base_entry.get('awards', 0)) if base_entry and base_entry.get('awards') is not None else 0
        observed_awards = base_aw + critics_pts_by_norm.get(nkey, 0) + future_pts_by_norm.get(nkey, 0)

        banked_box = compute_banked_box_office(film, cfg, bom_entry, base_entry, release_date, today)
        if banked_box['status'] == 'unverified':
            unverified_count += 1

        bom_as_of = parse_date(bom_entry.get('asOf')) if bom_entry else None
        rem_box, proj_final_gross_m = compute_remaining_box_office(
            cfg, banked_box, release_date, today, season_end, as_of_date=bom_as_of
        )
        awards_proj = compute_awards_projection(film, cfg, observed_awards, future_events_by_id, today, leaderboard_date)
        reception_proj = compute_reception_projection(film, cfg, rating_events, today, leaderboard_date)

        rem_awards = awards_proj['projectedRemainingAwards']
        rem_rec = reception_proj['projectedRemainingReception']
        rem_total = rem_box + rem_awards + rem_rec

        confidence = cfg.get('confidence', 'low')
        if confidence not in CONFIDENCE_SPREADS:
            confidence = 'low'
        spread_pct = CONFIDENCE_SPREADS[confidence]
        spread = round(abs(rem_total) * spread_pct)

        # Negative reception can pull remaining down to -10 per unbanked reception pillar
        min_possible_rem = (
            (-10 if not reception_proj['metacriticBanked'] else 0)
            + (-10 if not reception_proj['letterboxdBanked'] else 0)
        )
        rem_floor = max(min_possible_rem, rem_total - max(spread, reception_proj['cliffDown']))
        rem_ceiling = rem_total + max(spread, reception_proj['cliffUp'])

        official_int = int(official_pts)
        proj_final = official_int + rem_total
        floor_total = official_int + rem_floor
        ceiling_total = official_int + rem_ceiling

        source_tier = cfg.get('sourceTier') or ('researched' if cfg else 'low-data')

        films_out[film] = {
            'currentOfficialPoints': official_int,
            'bankedBoxOffice': banked_box['bankedPoints'],
            'bankedBoxOfficeSource': banked_box['source'],
            'boxOfficeStatus': banked_box['status'],
            'projectedFinalGrossMillions': proj_final_gross_m,
            'projectedRemainingBoxOffice': rem_box,
            'projectedRemainingAwards': rem_awards,
            'projectedRemainingMetacritic': reception_proj['projectedRemainingMetacritic'],
            'projectedRemainingLetterboxd': reception_proj['projectedRemainingLetterboxd'],
            'projectedRemainingReception': rem_rec,
            'projectedRemainingPoints': rem_total,
            'projectedFinalPoints': proj_final,
            'floor': floor_total,
            'projected': proj_final,
            'ceiling': ceiling_total,
            'remainingSpread': spread,
            'metacriticBanked': reception_proj['metacriticBanked'],
            'letterboxdBanked': reception_proj['letterboxdBanked'],
            'ratingsWatch': reception_proj['ratingsWatch'],
            'releaseDate': release_date.isoformat() if release_date else None,
            'eligibleForBoxOffice': bool(
                not cfg.get('isStreamingOnly', False)
                and (release_date is None or release_date >= BOX_START)
            ),
            'awardsTier': awards_proj['tier'],
            'awardsWeight': awards_proj['awardsWeight'],
            'momentumFactor': awards_proj['momentumFactor'],
            'momentumNote': awards_proj['momentumNote'],
            'confidence': confidence,
            'sourceTier': source_tier,
            'rationale': cfg.get('rationale') or 'Minimal tracked activity; baseline low-data estimate.',
            'releaseWindow': release_window_tag(release_date),
            'awardsGroup': awards_group_tag(awards_proj['tier']),
        }

    # Global schedule decay summary
    resolved_global = [eid for eid, ds, _, _ in AWARD_SCHEDULE if (eid in future_events_by_id or today > dt.date.fromisoformat(ds))]
    upcoming_global = [eid for eid, ds, _, _ in AWARD_SCHEDULE if eid not in resolved_global]
    rem_global_weight = round(sum(w for eid, _, w, _ in AWARD_SCHEDULE if eid in upcoming_global), 4)

    return {
        'version': 1,
        'lastUpdated': now_iso,
        'asOfDate': today.isoformat(),
        'leaderboardUpdated': scores_data.get('leaderboardUpdated'),
        'seasonEnd': season_end.isoformat(),
        'filmCount': len(films_out),
        'unverifiedBoxOfficeCount': unverified_count,
        'awardsSchedule': {
            'remainingWeight': rem_global_weight,
            'resolvedEvents': resolved_global,
            'upcomingEvents': upcoming_global,
        },
        'films': films_out,
    }


def write_atomic(path: Path, payload: dict[str, Any]) -> None:
    text = json.dumps(payload, ensure_ascii=False, indent=2) + '\n'
    fd, tmp_name = tempfile.mkstemp(dir=str(path.parent), prefix='.mystic-ball-', suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text)
        os.replace(tmp_name, path)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def main() -> int:
    out_path = DATA / 'mystic-ball-predictions.json'
    try:
        scores_data = load_json(DATA / 'scores.json', {})
        inputs_data = load_json(DATA / 'mystic-ball-inputs.json', {})
        boxoffice_data = load_json(DATA / 'boxoffice.json', {})
        baseline_data = load_json(DATA / 'baseline.json', {})
        critics_data = load_json(DATA / 'critics.json', [])
        future_data = load_json(DATA / 'future_awards.json', {})
        ratings_data = load_json(DATA / 'rating_snapshots.json', {})
        watchlist_data = load_json(DATA / 'rating_watchlist.json', {})
        if isinstance(watchlist_data, dict):
            crit_w = watchlist_data.get('critical') or {}
            aud_w = watchlist_data.get('audience') or {}
            for fname, fcfg in (inputs_data.get('films') or {}).items():
                if fcfg.get('currentMetascore') is None and fname in crit_w:
                    fcfg['currentMetascore'] = crit_w[fname]
                if fcfg.get('currentLetterboxd') is None and fname in aud_w:
                    fcfg['currentLetterboxd'] = aud_w[fname]

        if not inputs_data.get('films'):
            raise ValueError('data/mystic-ball-inputs.json is missing films configuration')

        result = build_predictions(
            scores_data=scores_data,
            inputs_data=inputs_data,
            boxoffice_data=boxoffice_data,
            baseline_data=baseline_data,
            critics_data=critics_data,
            future_data=future_data,
            ratings_data=ratings_data,
        )
        prior = load_json(out_path, None)
        if isinstance(prior, dict):
            prior_cmp = {k: v for k, v in prior.items() if k != 'lastUpdated'}
            next_cmp = {k: v for k, v in result.items() if k != 'lastUpdated'}
            if prior_cmp == next_cmp:
                print('Mystic Ball predictions unchanged; preserving existing snapshot and timestamp.')
                return 0
        write_atomic(out_path, result)
        print(
            f"Mystic Ball predictions generated for {result['filmCount']} films "
            f"(remaining awards weight {result['awardsSchedule']['remainingWeight']:.0%}, "
            f"unverified box office: {result['unverifiedBoxOfficeCount']})."
        )
        return 0
    except Exception as exc:
        print(f'Mystic Ball update failed; preserving prior predictions: {exc}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
