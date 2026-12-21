import assert from 'node:assert/strict';
import test from 'node:test';
import { describe, groupsFor, shared, webUrl } from '../public/field/js-interface/profile-study.js';

const curator = 'practitioner:chiara-canali';
const show = 'project:synthetic-horizons';
const work = 'artwork:the-artist';
const nodes = [curator, show, work, 'project:a', 'publication:book', 'practitioner:one', 'practitioner:two', 'artwork:a']
  .map(id => ({ id, type: id.split(':')[0], name: id.split(':')[1] }));
const byId = new Map(nodes.map(n => [n.id, n]));

function graphOf(...edges: string[][]) {
  const links = edges.map(([source, type, target, created_by]) => ({ source, type, target, created_by }));
  return { byId, edgesFor: (id: string) => links.filter(e => e.source === id || e.target === id) };
}

test('study keeps the original directed triple for evidence and prioritizes the featured show and work', () => {
  const graph = graphOf(
    ['project:a', 'CURATED_BY', curator], [show, 'CURATED_BY', curator], [show, 'CURATED_BY', curator],
    ['publication:book', 'CREATED_BY', curator], [work, 'CREATED_BY', curator],
    ['artwork:a', 'EXHIBITED_AT', show], [work, 'EXHIBITED_AT', show],
  );
  const groups = groupsFor(graph, curator);
  assert.deepEqual(groups.map((g: any) => g.label), ['Curated shows', 'Works', 'Publications']);
  assert.equal(groups[0].items.length, 2);
  assert.deepEqual(groups[0].items[0].edge, { source: show, type: 'CURATED_BY', target: curator, created_by: undefined });
  assert.equal(groupsFor(graph, show)[0].items[0].node.id, work);
  assert.equal(groupsFor(graph, work)[0].label, 'Creators');
  assert.equal(describe(graph, byId.get(work)).credit, 'chiara-canali');
});

test('missing nodes and inferred links cannot appear in the study', () => {
  const graph = graphOf(
    ['project:missing', 'CURATED_BY', curator], [curator, 'STYLE_KIN', work],
    [curator, 'SUGGESTS_CREATED_BY', show], [work, 'VISUALLY_AFFINE', curator],
    [curator, 'RELATED_TO', show, 'embedding-multimodal-v1'],
  );
  assert.deepEqual(groupsFor(graph, curator), []);
});

test('overlap counts distinct incoming participants only, excluding curators and reversed links', () => {
  const graph = graphOf(
    [show, 'CURATED_BY', curator], ['project:a', 'CURATED_BY', curator],
    ['practitioner:one', 'PARTICIPATED_IN', show], ['practitioner:one', 'PARTICIPATED_IN', 'project:a'],
    ['practitioner:one', 'PARTICIPATED_IN', show], ['practitioner:two', 'PARTICIPATED_IN', show],
    ['project:a', 'PARTICIPATED_IN', 'practitioner:two'],
  );
  const first = describe(graph, byId.get(show));
  const other = describe(graph, byId.get('project:a'));
  assert.deepEqual(shared(first.participants, other.participants), [byId.get('practitioner:one')]);
});

test('only explicit web addresses can be used as images or source links', () => {
  for (const bad of [null, undefined, 'data:text/html,test', 'javascript:void(0)', '//example.org/x', '/x']) {
    assert.equal(webUrl(bad), '');
  }
  assert.equal(webUrl('https://example.org/a b'), 'https://example.org/a%20b');
});
