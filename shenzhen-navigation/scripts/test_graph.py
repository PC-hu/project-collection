"""Run with python -m unittest discover -s scripts in the data environment."""
import unittest

from build_graph import BIKE, CAR, WALK, Way, barrier_access, permissions, split_roads, turn_rules


def way(identifier, *refs):
    return Way(identifier, [(i, i, 0) for i in refs], '', 'residential', 25, 7, 7, False)


class RoadRules(unittest.TestCase):
    def test_oneway(self):
        self.assertEqual(permissions({'highway': 'residential', 'oneway': '-1'}), (WALK, 7))
        self.assertEqual(permissions({'highway': 'residential', 'oneway': 'yes',
                                      'oneway:bicycle': 'no'}), (7, BIKE | WALK))
        self.assertEqual(permissions({'highway': 'motorway'}), (CAR, 0))
        self.assertEqual(permissions({'highway': 'residential', 'motor_vehicle:forward': 'no'}), (3, 7))
        self.assertEqual(permissions({'highway': 'tertiary', 'junction': 'roundabout'}), (7, WALK))

    def test_permissions(self):
        self.assertEqual(permissions({'highway': 'service', 'access': 'private'}), (0, 0))
        self.assertEqual(permissions({'highway': 'service', 'access': 'no', 'foot': 'yes'}), (WALK, WALK))
        self.assertEqual(permissions({'highway': 'footway', 'bicycle': 'yes'}), (3, 3))
        self.assertEqual(permissions({'highway': 'cycleway', 'access': 'yes'}), (BIKE, BIKE))

    def test_barrier(self):
        barriers = {2: barrier_access({'barrier': 'bollard'})}
        vertices, edges = split_roads([way(10, 1, 2, 3)], barriers, [])
        rules, _ = turn_rules(vertices, edges, [], barriers)
        self.assertEqual([(r['from'], r['to'], r['mask']) for r in rules], [(0, 1, CAR), (1, 0, CAR)])

    def test_no_u_turn_on_same_way(self):
        relations = [({'restriction': 'no_u_turn', 'except': 'bicycle'},
                      [('from', 'w', 10), ('via', 'n', 2), ('to', 'w', 10)])]
        vertices, edges = split_roads([way(10, 1, 2, 3)], {}, relations)
        rules, _ = turn_rules(vertices, edges, relations, {})
        self.assertEqual([(r['from'], r['to'], r['mask']) for r in rules], [(0, 0, CAR), (1, 1, CAR)])

    def test_via_way(self):
        relations = [({'restriction': 'only_left_turn'}, [
            ('from', 'w', 10), ('via', 'w', 11), ('via', 'w', 12), ('to', 'w', 13),
        ])]
        roads = [way(10, 1, 2), way(11, 4, 3, 2), way(12, 4, 5), way(13, 5, 6), way(14, 3, 7)]
        vertices, edges = split_roads(roads, {}, relations)
        _, sequences = turn_rules(vertices, edges, relations, {})
        self.assertEqual(sequences, [dict(edges=[0, 5, 3, 6, 8], mask=BIKE | CAR, only=True)])


if __name__ == '__main__':
    unittest.main()
