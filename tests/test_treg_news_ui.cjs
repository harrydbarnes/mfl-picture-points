'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const list = {children: [], append(item) { this.children.push(item); }, get childElementCount() { return this.children.length; }};
const date = {textContent: ''};
const section = {hidden: true, querySelector(selector) { return selector === 'ul' ? list : date; }};
const document = {
  getElementById(id) { return id === 'film-news' ? section : null; },
  createElement() { return {children: [], append(item) { this.children.push(item); }}; },
};
const fetch = async () => ({ok: true, json: async () => ({checkedAt: '2026-12-29T00:00:00Z', articles: [
  {title: '<img src=x onerror=alert(1)>', url:'https://example.com/story'},
  {title: 'unsafe', url:'javascript:alert(1)'},
]})});
const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'news.js'), 'utf8');
const context = {document, fetch, AbortSignal, URL, Date};
vm.runInNewContext(source, context);
setImmediate(() => {
 assert.equal(section.hidden, false);
 assert.equal(list.children.length, 1);
 assert.equal(list.children[0].children[0].textContent, '<img src=x onerror=alert(1)>');
 assert.match(date.textContent, /Last checked/);
 console.log('Optional headlines render as text and reject unsafe links.');
});
