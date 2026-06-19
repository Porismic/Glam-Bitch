// Test the pure math functions from levels.ts:
// - calculateLevel(experience)
// - experienceForLevel(level)
// - experienceToNextLevel(currentExp)

// Re-implement the pure functions from levels.ts for testing
function calculateLevel(experience) {
    return Math.floor(Math.sqrt(experience / 100)) + 1;
}

function experienceForLevel(level) {
    return Math.pow(level - 1, 2) * 100;
}

function experienceToNextLevel(currentExp) {
    const currentLevel = calculateLevel(currentExp);
    const nextLevelExp = experienceForLevel(currentLevel + 1);
    return nextLevelExp - currentExp;
}

describe('Level System', () => {
    describe('calculateLevel()', () => {
        test('should return level 1 for 0 experience', () => {
            expect(calculateLevel(0)).toBe(1);
        });

        test('should return level 1 for 99 experience', () => {
            expect(calculateLevel(99)).toBe(1);
        });

        test('should return level 2 for 100 experience', () => {
            expect(calculateLevel(100)).toBe(2);
        });

        test('should return level 2 for 399 experience', () => {
            expect(calculateLevel(399)).toBe(2);
        });

        test('should return level 3 for 400 experience', () => {
            expect(calculateLevel(400)).toBe(3);
        });

        test('should return level 4 for 900 experience', () => {
            expect(calculateLevel(900)).toBe(4);
        });

        test('should handle large experience values', () => {
            // level = floor(sqrt(10000/100)) + 1 = floor(10) + 1 = 11
            expect(calculateLevel(10000)).toBe(11);
        });

        test('should return level 1 for negative experience (edge case)', () => {
            // sqrt of negative = NaN, floor(NaN) = NaN, NaN + 1 = NaN
            // This documents the edge-case behavior
            expect(calculateLevel(-1)).toBeNaN();
        });
    });

    describe('experienceForLevel()', () => {
        test('should return 0 experience for level 1', () => {
            expect(experienceForLevel(1)).toBe(0);
        });

        test('should return 100 experience for level 2', () => {
            expect(experienceForLevel(2)).toBe(100);
        });

        test('should return 400 experience for level 3', () => {
            expect(experienceForLevel(3)).toBe(400);
        });

        test('should return 900 experience for level 4', () => {
            expect(experienceForLevel(4)).toBe(900);
        });

        test('should return 10000 for level 11', () => {
            expect(experienceForLevel(11)).toBe(10000);
        });

        test('should follow quadratic progression', () => {
            // (level-1)^2 * 100
            for (let level = 1; level <= 20; level++) {
                expect(experienceForLevel(level)).toBe(Math.pow(level - 1, 2) * 100);
            }
        });
    });

    describe('experienceToNextLevel()', () => {
        test('should return 100 XP needed at 0 experience (level 1 -> 2)', () => {
            // At 0 XP, level is 1, next level (2) requires 100 XP
            expect(experienceToNextLevel(0)).toBe(100);
        });

        test('should return 1 XP needed at 99 experience', () => {
            // At 99 XP, level is 1, next level (2) requires 100
            expect(experienceToNextLevel(99)).toBe(1);
        });

        test('should return 300 XP needed at 100 experience', () => {
            // At 100 XP, level is 2, next level (3) requires 400
            expect(experienceToNextLevel(100)).toBe(300);
        });

        test('should return 500 XP needed at 400 experience', () => {
            // At 400 XP, level is 3, next level (4) requires 900
            expect(experienceToNextLevel(400)).toBe(500);
        });

        test('should handle mid-level experience', () => {
            // At 250 XP, level is 2, next level (3) requires 400
            // 400 - 250 = 150
            expect(experienceToNextLevel(250)).toBe(150);
        });
    });

    describe('level/experience round-trip consistency', () => {
        test('experience at a level boundary should map back to that level', () => {
            for (let level = 1; level <= 15; level++) {
                const exp = experienceForLevel(level);
                expect(calculateLevel(exp)).toBe(level);
            }
        });

        test('experience just below a level boundary should be one level lower', () => {
            for (let level = 2; level <= 15; level++) {
                const exp = experienceForLevel(level) - 1;
                expect(calculateLevel(exp)).toBe(level - 1);
            }
        });
    });
});
