// src/modules/tournaments/tournaments.scoring.spec.ts
import { BadRequestException } from '@nestjs/common';
import { assignTargetsRoundRobin, rankQualificationStandings, scoreArrowEnd } from './tournaments.scoring';

describe('Tournaments scoring helpers (Ianseo-aligned)', () => {
    it('scores arrow ends accurately with X, 10, numbers, and M', () => {
        const res = scoreArrowEnd(['x', '10', '9', '8', '7', 'm']);
        expect(res).toEqual({
            normalizedArrows: ['X', '10', '9', '8', '7', 'M'],
            endTotal: 44,
            goldsCount: 2,
            xCount: 1,
        });
    });

    it('rejects invalid arrow tokens', () => {
        expect(() => scoreArrowEnd(['11'])).toThrow(BadRequestException);
    });

    it('ranks qualification standings by Total -> 10+X -> X', () => {
        const ranked = rankQualificationStandings([
            { entryId: 'a', totalScore: 300, goldsCount: 10, xCount: 2 },
            { entryId: 'b', totalScore: 300, goldsCount: 10, xCount: 5 },
            { entryId: 'c', totalScore: 300, goldsCount: 12, xCount: 1 },
            { entryId: 'd', totalScore: 310, goldsCount: 8, xCount: 0 },
        ]);

        expect(ranked.map((r) => [r.entryId, r.rank])).toEqual([
            ['d', 1],
            ['c', 2],
            ['b', 3],
            ['a', 4],
        ]);
    });

    it('assigns targets round-robin mixing clubs', () => {
        const assignments = assignTargetsRoundRobin(
            [
                { id: '1', clubOrSchool: 'CAS' },
                { id: '2', clubOrSchool: 'CAS' },
                { id: '3', clubOrSchool: 'Royal' },
                { id: '4', clubOrSchool: 'Ananda' },
            ],
            4,
        );

        expect(assignments.map((a) => a.targetAssignment)).toEqual(['01A', '01B', '01C', '01D']);
        // First 3 seats should come from 3 different clubs
        expect(assignments[0].entryId).toBe('1');
        expect(assignments[1].entryId).toBe('3');
        expect(assignments[2].entryId).toBe('4');
        expect(assignments[3].entryId).toBe('2');
    });
});
