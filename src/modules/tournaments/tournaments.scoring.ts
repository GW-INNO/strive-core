// src/modules/tournaments/tournaments.scoring.ts
import { BadRequestException } from '@nestjs/common';

export interface ScoredEnd {
    normalizedArrows: string[];
    endTotal: number;
    goldsCount: number; // 10 + X
    xCount: number;     // X only
}

const VALID_ARROW_VALUES = new Set(['X', '10', '9', '8', '7', '6', '5', '4', '3', '2', '1', 'M']);

/**
 * Validates and scores a World Archery arrow end (e.g. ["X", "10", "9", "8", "7", "M"]).
 */
export function scoreArrowEnd(arrows: string[]): ScoredEnd {
    if (!Array.isArray(arrows) || arrows.length === 0) {
        throw new BadRequestException('Arrows array must contain at least one value.');
    }

    let endTotal = 0;
    let goldsCount = 0;
    let xCount = 0;
    const normalizedArrows: string[] = [];

    for (const raw of arrows) {
        const val = String(raw).trim().toUpperCase();
        if (!VALID_ARROW_VALUES.has(val)) {
            throw new BadRequestException(`Invalid arrow value "${raw}". Allowed: X, 10–1, M.`);
        }
        normalizedArrows.push(val);
        if (val === 'X') {
            endTotal += 10;
            goldsCount += 1;
            xCount += 1;
        } else if (val === '10') {
            endTotal += 10;
            goldsCount += 1;
        } else if (val === 'M') {
            endTotal += 0;
        } else {
            endTotal += Number(val);
        }
    }

    return { normalizedArrows, endTotal, goldsCount, xCount };
}

export interface StandingCandidate {
    entryId: string;
    totalScore: number;
    goldsCount: number;
    xCount: number;
}

/**
 * Standard Ianseo / World Archery qualification tie-break comparator:
 * Total Score DESC -> 10+X (Golds) DESC -> X Count DESC.
 */
export function rankQualificationStandings<T extends StandingCandidate>(rows: T[]): Array<T & { rank: number }> {
    const sorted = [...rows].sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (b.goldsCount !== a.goldsCount) return b.goldsCount - a.goldsCount;
        return b.xCount - a.xCount;
    });

    return sorted.map((row, idx) => {
        if (idx === 0) return { ...row, rank: 1 };
        const prev = sorted[idx - 1];
        const isTie =
            row.totalScore === prev.totalScore &&
            row.goldsCount === prev.goldsCount &&
            row.xCount === prev.xCount;
        return { ...row, rank: isTie ? idx : idx + 1 };
    });
}

/**
 * Generates target assignments (e.g. "01A", "01B", "01C", "01D")
 * spreading archers from the same club/school across targets.
 */
export function assignTargetsRoundRobin<T extends { id: string; clubOrSchool?: string | null }>(
    entries: T[],
    archersPerTarget = 4,
): Array<{ entryId: string; targetAssignment: string }> {
    const seats = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, Math.min(Math.max(archersPerTarget, 1), 6));
    const grouped = new Map<string, T[]>();

    for (const entry of entries) {
        const key = (entry.clubOrSchool || 'UNASSIGNED').trim().toLowerCase();
        const list = grouped.get(key) || [];
        list.push(entry);
        grouped.set(key, list);
    }

    // Round-robin interleave clubs so teammates rarely share the same target
    const buckets = Array.from(grouped.values()).sort((a, b) => b.length - a.length);
    const ordered: T[] = [];
    let added = true;
    while (added) {
        added = false;
        for (const bucket of buckets) {
            const next = bucket.shift();
            if (next) {
                ordered.push(next);
                added = true;
            }
        }
    }

    return ordered.map((entry, idx) => {
        const targetNo = String(Math.floor(idx / seats.length) + 1).padStart(2, '0');
        const seat = seats[idx % seats.length];
        return { entryId: entry.id, targetAssignment: `${targetNo}${seat}` };
    });
}
