'use strict';
// Separate leaderboard deltas from sourced events: a delta may have several causes.
function selectFeedCards(groups, filter, films, sameFilm) {
 const relevant = card => filter !== 'mine' || card.results.some(r => films.some(f => sameFilm(f, r.film)));
 const byType = card => filter === 'awards' ? card.type === 'awards' : filter === 'box' ? card.type === 'box' : true;
 const sorted = groups.filter(card => relevant(card) && byType(card)).sort((a,b) => new Date(b.date)-new Date(a.date) || a.title.localeCompare(b.title));
 return {events: sorted.filter(card => card.type !== 'leaderboard'), changes: sorted.filter(card => card.type === 'leaderboard')};
}
if (typeof module !== 'undefined') module.exports = {selectFeedCards};
