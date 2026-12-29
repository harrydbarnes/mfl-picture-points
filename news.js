'use strict';
// Optional headlines are links for context and never contribute to scoring.
async function showFilmNews() {
 const section = document.getElementById('film-news');
 if (!section) return;
 try {
  const response = await fetch('data/treg-news.json', {cache: 'no-cache', signal: AbortSignal.timeout(8000)});
  if (!response.ok) return;
  const data = await response.json();
  if (!Array.isArray(data.articles) || !data.articles.length) return;
  const checked = Date.parse(data.checkedAt);
  section.querySelector('.film-news-date').textContent = Number.isFinite(checked)
   ? 'Last checked ' + new Date(checked).toLocaleString('en-GB') + '. Headlines may be out of date.'
   : 'Check the dates on the original articles.';
  const list = section.querySelector('ul');
  for (const article of data.articles.slice(0, 8)) {
   if (typeof article.title !== 'string' || typeof article.url !== 'string') continue;
   let url; try { url = new URL(article.url); } catch { continue; }
   if (url.protocol !== 'https:' || url.username || url.password) continue;
   const item = document.createElement('li'), link = document.createElement('a');
   link.href = url.href; link.textContent = article.title; link.target = '_blank'; link.rel = 'noopener noreferrer';
   item.append(link); list.append(item);
  }
  if (list.childElementCount) section.hidden = false;
 } catch { /* Optional feed cannot block scores. */ }
}
if (typeof document !== 'undefined') showFilmNews();
