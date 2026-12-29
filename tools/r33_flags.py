#!/usr/bin/env python3
"""Round 33: every course's pin flag redrawn from its real flag (Taylor, Dec 28 23:56 CT; research in round-33/flags/RESEARCH.md).
Writes the `flag` key of scenery/<key>.js (v: 33 = drawn by game/08 flagTexture33). Franklin Bridge stays as it was (Taylor);
Grey Oaks stays as Taylor specified it (Dec 26); Santaluz has no flag on record, so it keeps its red flag. Rerunnable.
  python3 tools/r33_flags.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from r33_marks import set_key, REPO

GREEN = '#1f4d36'
RM_EAST = {str(n): {'bg2': '#c8202e'} for n in (3, 4, 15, 16, 17, 18)}   # Composite holes from the East course (E1, E2, E3, E4, E17, E18)
FLAGS = {
    # yellow, dark green serif capitals stacked AUGUSTA / NATIONAL / GOLF / CLUB, slightly italic; the club's map emblem left out
    'augusta': {'bg': '#f3e01c', 'ink': '#0b5d3b', 'name': 'Augusta National', 'font': 'serif', 'italic': True, 'upper': True,
                'layout': 'stack', 'lines': ['AUGUSTA', 'NATIONAL', 'GOLF', 'CLUB']},
    # no flag on record: Taylor's design, "The Little Course" in a fun face, a kid golfer at the finish (not the club logo's golfer)
    'little-course': {'bg': '#ffffff', 'ink': '#1b2a6b', 'name': 'The Little Course', 'font': 'fun', 'emblem': 'kid', 'emblemInk': '#1e8c45'},
    # gold, black lettering; the club's ring-and-stars emblem left out
    'legends-north': {'bg': '#f2cc0f', 'ink': '#111111', 'name': 'Legends North', 'font': 'serif', 'upper': True},
    'legends-south': {'bg': '#f2cc0f', 'ink': '#111111', 'name': 'Legends South', 'font': 'serif', 'upper': True},
    # green and white checks, big squares (4 by 3), no emblem on the course flag
    'cypress-point': {'bg': '#1f6b3a', 'bg2': '#ffffff', 'pattern': 'checker', 'cells': [4, 3], 'ink': '#1f6b3a', 'name': 'Cypress Point', 'font': 'serif'},
    # white, warm brown serif title case under a tree; the club's pine logo replaced by a simple windswept pine of our own
    'torrey-south': {'bg': '#ffffff', 'ink': '#6b4a2b', 'name': 'Torrey Pines', 'sub': 'SOUTH', 'font': 'serif', 'emblem': 'pine', 'emblemInk': '#2e6b34'},
    'torrey-north': {'bg': '#ffffff', 'ink': '#6b4a2b', 'name': 'Torrey Pines', 'sub': 'NORTH', 'font': 'serif', 'emblem': 'pine', 'emblemInk': '#2e6b34'},
    # off-white with a dark green border, gold serif; the club's monogram replaced by a plain wheat sprig
    'sage-valley': {'bg': '#f4f1e8', 'border': GREEN, 'ink': '#a98a3e', 'name': 'Sage Valley', 'font': 'serif', 'upper': True, 'emblem': 'wheat'},
    # white, navy sans capitals TPC SAWGRASS over a small spaced line; the TPC shield left out
    'sawgrass-stadium': {'bg': '#ffffff', 'ink': '#1c2b4f', 'name': 'TPC Sawgrass', 'sub': 'HOME OF THE PLAYERS', 'font': 'sans', 'upper': True},
    # white out (1-9) and on 18, red in (10-17); serif capitals
    'old-course': {'bg': '#ffffff', 'ink': '#1c2b4f', 'name': 'The Old Course', 'font': 'serif', 'upper': True,
                   'byHole': {str(n): {'bg': '#c8102e', 'ink': '#ffffff'} for n in range(10, 18)}},
    # split on the diagonal: white by the pole, blue out to the fly (West); the Composite's East holes red
    'royal-melbourne-west': {'bg': '#ffffff', 'bg2': '#2f6fd6', 'pattern': 'diag', 'ink': '#1c2b4f', 'numInk': '#ffffff', 'name': 'Royal Melbourne', 'font': 'sans', 'upper': True, 'layout': 'stack', 'lines': ['ROYAL', 'MELBOURNE'], 'stackX': 0.3, 'stackW': 0.5, 'numX': 0.84, 'numOutline': '#111111'},
    'royal-melbourne-composite': {'bg': '#ffffff', 'bg2': '#2f6fd6', 'pattern': 'diag', 'ink': '#1c2b4f', 'numInk': '#ffffff', 'name': 'Royal Melbourne', 'font': 'sans', 'upper': True, 'layout': 'stack', 'lines': ['ROYAL', 'MELBOURNE'], 'stackX': 0.3, 'stackW': 0.5, 'numX': 0.84, 'numOutline': '#111111', 'byHole': RM_EAST},
    # Taylor's reference (Dec 28): white, "Pebble Beach" in dark green classic serif, a simple cypress of our own in the middle;
    # no ring, no rocky crest, no 1919
    'pebble-beach': {'bg': '#ffffff', 'ink': GREEN, 'name': 'Pebble Beach', 'font': 'serif', 'emblem': 'cypress', 'layout': 'emblem-mid'},
}

if __name__ == '__main__':
    for key, F in FLAGS.items():
        f = os.path.join(REPO, 'scenery', key + '.js'); t = open(f, encoding='utf-8').read()
        open(f, 'w', encoding='utf-8').write(set_key(t, 'flag', dict({'v': 33}, **F))); print('flag', key)
