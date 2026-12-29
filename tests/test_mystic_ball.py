#!/usr/bin/env python3
"""Automated tests for Mystic Ball scoring rules, anti-double-counting, decay, and seed completeness."""
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

import mystic_ball as mb


def test_milestones_and_box_office_anti_double_counting():
    assert mb.milestone_bonus(24.9) == 0
    assert mb.milestone_bonus(25.1) == 10
    assert mb.milestone_bonus(50.1) == 25
    assert mb.milestone_bonus(200.1) == 130

    scores = {'Film A': 150, 'Pre Season': 200, 'Streaming': 10}
    inputs = {
        'films': {
            'Film A': {
                'releaseDate': '2026-11-20',
                'projectedDomesticMillions': 80.0,
                'projectedNo1Weekends': 1,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
                'confidence': 'high',
            },
            'Pre Season': {
                'releaseDate': '2026-09-25',
                'projectedDomesticMillions': 300.0,
                'projectedNo1Weekends': 3,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
                'confidence': 'high',
            },
            'Streaming': {
                'releaseDate': '2026-12-18',
                'isStreamingOnly': True,
                'projectedDomesticMillions': 100.0,
                'projectedNo1Weekends': 2,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
                'confidence': 'high',
            },
        }
    }
    # Banked $60m (score = 60 + 10($25m) + 15($50m) + 20(#1) = 105)
    boxoffice = {
        'films': {
            'Film A': {
                'score': 105,
                'gross': 60_000_000,
                'releaseDate': '2026-11-20',
                'weeksAtNumberOne': 1,
            }
        }
    }
    out = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'December 7, 2026'},
        inputs_data=inputs,
        boxoffice_data=boxoffice,
        baseline_data={'films': {}},
        critics_data=[],
        future_data={'events': []},
        ratings_data={'events': []},
        today=dt.date(2026, 12, 8),
    )
    fa = out['films']['Film A']
    # Calibrated pace-blended remaining: $60m in 18d (tau=18, blend_w~0.47) -> ~$87m -> 27 gross + 15 ($75m milestone) = 42
    assert fa['projectedRemainingBoxOffice'] == 42, f"Expected 42, got {fa['projectedRemainingBoxOffice']}"
    assert fa['bankedBoxOfficeSource'] == 'boxoffice'
    assert out['films']['Pre Season']['projectedRemainingBoxOffice'] == 0
    assert out['films']['Pre Season']['eligibleForBoxOffice'] is False
    assert out['films']['Streaming']['projectedRemainingBoxOffice'] == 0


def test_banked_box_office_hierarchy_and_missing_data():
    scores = {'Override': 50, 'BaselineOnly': 99, 'Unverified': 180, 'Unreleased': 0}
    inputs = {
        'films': {
            'Override': {
                'releaseDate': '2026-11-01',
                'projectedDomesticMillions': 40.0,
                'bankedBoxOfficeOverride': 30,
                'bankedGrossMillionsOverride': 20.0,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
            },
            'BaselineOnly': {
                'releaseDate': '2026-11-13',
                'projectedDomesticMillions': 85.0,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
            },
            'Unverified': {
                'releaseDate': '2026-11-25',
                'projectedDomesticMillions': 20.0,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
            },
            'Unreleased': {
                'releaseDate': '2026-12-25',
                'projectedDomesticMillions': 30.0,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
            },
        }
    }
    baseline = {
        'films': {
            'Override': {'boxOffice': 10, 'awards': 0, 'boxBonuses': []},
            'BaselineOnly': {
                'boxOffice': 102,
                'awards': 0,
                'boxBonuses': [{'label': 'Passed $25m domestic', 'points': 10}, {'label': 'Passed $50m domestic', 'points': 15}],
            },
        }
    }
    boxoffice = {'films': {'Override': {'score': 15, 'gross': 15_000_000, 'weeksAtNumberOne': 0}}}
    out = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'December 7, 2026'},
        inputs_data=inputs,
        boxoffice_data=boxoffice,
        baseline_data=baseline,
        critics_data=[],
        future_data={'events': []},
        ratings_data={'events': []},
        today=dt.date(2026, 12, 8),
    )
    assert out['films']['Override']['bankedBoxOfficeSource'] == 'override'
    assert out['films']['Override']['bankedBoxOffice'] == 30
    assert out['films']['BaselineOnly']['bankedBoxOfficeSource'] == 'baseline'
    assert out['films']['BaselineOnly']['bankedBoxOffice'] == 102
    # Must never infer banked box office from official=180
    assert out['films']['Unverified']['bankedBoxOffice'] == 0
    assert out['films']['Unverified']['boxOfficeStatus'] == 'unverified'
    assert out['films']['Unreleased']['bankedBoxOffice'] == 0
    assert out['films']['Unreleased']['boxOfficeStatus'] == 'unreleased'


def test_partially_banked_and_negative_reception():
    scores = {'Mixed': 10, 'BadFilm': 0}
    inputs = {
        'films': {
            'Mixed': {
                'releaseDate': '2026-11-01',
                'projectedDomesticMillions': 0.0,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': 40,
                'projectedLetterboxdPoints': 70,
                'confidence': 'high',
            },
            'BadFilm': {
                'releaseDate': '2026-11-01',
                'projectedDomesticMillions': 0.0,
                'awardsTier': 'non-contender',
                'awardsWeight': 0.0,
                'projectedMetacriticPoints': -10,
                'projectedLetterboxdPoints': -5,
                'confidence': 'medium',
            },
        }
    }
    # Before Jan 4: both unbanked, negative supported
    pre_jan = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'December 7, 2026'},
        inputs_data=inputs,
        boxoffice_data={'films': {}},
        baseline_data={'films': {}},
        critics_data=[],
        future_data={'events': []},
        ratings_data={'events': []},
        today=dt.date(2026, 12, 8),
    )
    assert pre_jan['films']['Mixed']['projectedRemainingReception'] == 110
    assert pre_jan['films']['Mixed']['metacriticBanked'] is False
    assert pre_jan['films']['Mixed']['letterboxdBanked'] is False
    assert pre_jan['films']['BadFilm']['projectedRemainingReception'] == -15
    assert pre_jan['films']['BadFilm']['floor'] >= -20

    # After Jan 4 (Metacritic banked, Letterboxd still pending)
    mid_season = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'January 5, 2027'},
        inputs_data=inputs,
        boxoffice_data={'films': {}},
        baseline_data={'films': {}},
        critics_data=[],
        future_data={'events': []},
        ratings_data={'events': [{'id': 'critical-rating', 'type': 'critical', 'results': [{'film': 'Mixed', 'points': 40}]}]},
        today=dt.date(2027, 1, 6),
    )
    assert mid_season['films']['Mixed']['metacriticBanked'] is True
    assert mid_season['films']['Mixed']['letterboxdBanked'] is False
    assert mid_season['films']['Mixed']['projectedRemainingMetacritic'] == 0
    assert mid_season['films']['Mixed']['projectedRemainingLetterboxd'] == 70
    assert mid_season['films']['Mixed']['projectedRemainingReception'] == 70

    # After Mar 1 (both banked)
    late_season = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'March 2, 2027'},
        inputs_data=inputs,
        boxoffice_data={'films': {}},
        baseline_data={'films': {}},
        critics_data=[],
        future_data={'events': []},
        ratings_data={'events': []},
        today=dt.date(2027, 3, 3),
    )
    assert late_season['films']['Mixed']['metacriticBanked'] is True
    assert late_season['films']['Mixed']['letterboxdBanked'] is True
    assert late_season['films']['Mixed']['projectedRemainingReception'] == 0


def test_awards_decay_momentum_and_convergence():
    # Verify broad weights match 15 / 15 / 30 / 40 = 1.00
    by_period = {}
    for _, _, w, p in mb.AWARD_SCHEDULE:
        by_period[p] = round(by_period.get(p, 0.0) + w, 4)
    assert by_period == {'december': 0.15, 'globes': 0.15, 'guilds-bafta': 0.30, 'oscars': 0.40}, by_period

    scores = {'Surprise Winner': 140, 'Quiet Contender': 20}
    inputs = {
        'films': {
            'Surprise Winner': {
                'releaseDate': '2026-06-01',
                'projectedDomesticMillions': 0.0,
                'awardsTier': 'craft-tech',
                'awardsWeight': 0.5,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
                'confidence': 'medium',
            },
            'Quiet Contender': {
                'releaseDate': '2026-06-01',
                'projectedDomesticMillions': 0.0,
                'awardsTier': 'major-contender',
                'awardsWeight': 0.5,
                'projectedMetacriticPoints': 0,
                'projectedLetterboxdPoints': 0,
                'confidence': 'medium',
            },
        }
    }
    # Pending Golden Globe win announced on Jan 10 while leaderboard is still Jan 9
    future = {
        'events': [
            {
                'id': 'golden-globes-nomination',
                'date': '2026-12-07',
                'results': [{'film': 'Surprise Winner', 'points': 20}],
            },
            {
                'id': 'golden-globes-win',
                'date': '2027-01-10',
                'results': [{'film': 'Surprise Winner', 'points': 35}],
            },
        ]
    }
    jan10 = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'January 9, 2027'},
        inputs_data=inputs,
        boxoffice_data={'films': {}},
        baseline_data={'films': {}},
        critics_data=[],
        future_data=future,
        ratings_data={'events': []},
        today=dt.date(2027, 1, 10),
    )
    sw = jan10['films']['Surprise Winner']
    qc = jan10['films']['Quiet Contender']
    assert sw['momentumFactor'] > 1.0, 'Win should boost remaining Oscar momentum'
    assert qc['momentumFactor'] < 1.0, 'Zero Globes nom should trim major contender momentum'
    assert sw['projectedRemainingAwards'] >= 35, 'Unbanked Jan 10 win should be included without double-counting weight'

    # After season ends (2027-03-15): everything converges to zero remaining
    post_oscar = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'March 15, 2027'},
        inputs_data=inputs,
        boxoffice_data={'films': {}},
        baseline_data={'films': {}},
        critics_data=[],
        future_data=future,
        ratings_data={'events': []},
        today=dt.date(2027, 3, 15),
    )
    for name, item in post_oscar['films'].items():
        assert item['projectedRemainingPoints'] == 0, f'{name} should converge to 0 after Oscars'
        assert item['floor'] == item['projected'] == item['ceiling'] == item['currentOfficialPoints']


def test_live_data_coverage():
    scores = json.loads((ROOT / 'data/scores.json').read_text())['scores']
    inputs = json.loads((ROOT / 'data/mystic-ball-inputs.json').read_text())['films']
    preds = json.loads((ROOT / 'data/mystic-ball-predictions.json').read_text())['films']
    assert set(scores.keys()) == set(inputs.keys()), 'All 218 scores.json films must be in mystic-ball-inputs.json'
    assert set(scores.keys()) == set(preds.keys()), 'All 218 scores.json films must be in mystic-ball-predictions.json'
    assert 'Michael ' in preds and 'Send Help ' in preds


def test_pace_blending_nomination_weighting_and_ratings_cliffs():
    scores = {'Breakout': 120, 'OscarHeavy': 100, 'OscarLight': 100, 'CliffFilm': 50}
    inputs = {
        'films': {
            'Breakout': {'releaseDate': '2026-12-15', 'projectedDomesticMillions': 40, 'awardsTier': 'non-contender', 'confidence': 'medium'},
            'OscarHeavy': {'releaseDate': '2026-10-01', 'projectedDomesticMillions': 0, 'awardsTier': 'major-contender', 'awardsWeight': 0.5, 'confidence': 'medium'},
            'OscarLight': {'releaseDate': '2026-10-01', 'projectedDomesticMillions': 0, 'awardsTier': 'major-contender', 'awardsWeight': 0.5, 'confidence': 'medium'},
            'CliffFilm': {'releaseDate': '2026-10-01', 'projectedDomesticMillions': 0, 'awardsTier': 'non-contender', 'currentMetascore': 79, 'currentLetterboxd': 3.45, 'confidence': 'high'},
        }
    }
    boxoffice = {
        'films': {
            # Already beat $40m preseason in 14 days -> should still project remaining legs, capped at 2x ($80m)
            'Breakout': {'score': 70, 'gross': 45_000_000, 'releaseDate': '2026-12-15', 'weeksAtNumberOne': 0},
        }
    }
    future = {
        'events': [
            {
                'id': 'oscars-nomination',
                'date': '2027-01-21',
                'results': (
                    [{'film': 'OscarHeavy', 'points': 10} for _ in range(10)]
                    + [{'film': 'OscarLight', 'points': 10}]
                ),
            }
        ]
    }
    out = mb.build_predictions(
        scores_data={'scores': scores, 'leaderboardUpdated': 'January 22, 2027'},
        inputs_data=inputs,
        boxoffice_data=boxoffice,
        baseline_data={'films': {}},
        critics_data=[],
        future_data=future,
        ratings_data={'events': []},
        today=dt.date(2026, 12, 29),
    )
    br = out['films']['Breakout']
    assert br['projectedRemainingBoxOffice'] > 0, 'Breakout hit should project remaining legs'
    assert br['projectedFinalGrossMillions'] <= 80.0, f"Should cap at 2x preseason ($80m), got {br['projectedFinalGrossMillions']}"
    assert out['films']['OscarHeavy']['projectedRemainingAwards'] > out['films']['OscarLight']['projectedRemainingAwards']
    cf = out['films']['CliffFilm']
    assert len(cf['ratingsWatch']) == 2, f"Expected both MC and LB watches, got {cf['ratingsWatch']}"
    assert cf['ceiling'] - cf['projectedFinalPoints'] >= 60, 'Asymmetric cliff upside (+30 MC + 30 LB) should widen ceiling'

    # Ensure big blockbusters (>= $150m) anchor to asOf and don't double-adjust via declining weekly gains
    mega_out = mb.build_predictions(
        scores_data={'scores': {'Mega': 807}, 'leaderboardUpdated': 'December 28, 2026'},
        inputs_data={'films': {'Mega': {'releaseDate': '2026-12-18', 'projectedDomesticMillions': 928, 'projectedNo1Weekends': 4, 'awardsTier': 'craft-tech', 'confidence': 'medium'}}},
        boxoffice_data={'films': {'Mega': {
            'score': 807, 'gross': 637_032_645, 'releaseDate': '2026-12-18', 'weeksAtNumberOne': 2, 'asOf': '2026-12-27',
            'events': [
                {'date': '2026-12-20', 'kind': 'gross', 'points': 365},
                {'date': '2026-12-27', 'kind': 'gross', 'points': 272},
            ],
        }}},
        baseline_data={'films': {}},
        critics_data=[],
        future_data={'events': []},
        ratings_data={'events': []},
        today=dt.date(2026, 12, 29),
    )
    mega = mega_out['films']['Mega']
    assert mega['projectedFinalGrossMillions'] < 1200.0, f"Mega blockbuster blew up to ${mega['projectedFinalGrossMillions']}m"


if __name__ == '__main__':
    test_milestones_and_box_office_anti_double_counting()
    test_banked_box_office_hierarchy_and_missing_data()
    test_partially_banked_and_negative_reception()
    test_awards_decay_momentum_and_convergence()
    test_live_data_coverage()
    test_pace_blending_nomination_weighting_and_ratings_cliffs()
    print('Mystic Ball box-office milestones, hierarchy, reception banking, awards decay, momentum, convergence, pace, cliffs, and 218-film seed passed.')
