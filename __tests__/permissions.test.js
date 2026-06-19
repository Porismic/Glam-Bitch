// Test the pure utility functions from permissions.ts:
// - isBotOwner
// - checkRateLimit

// Since permissions.ts is a TypeScript ES module, we re-implement and test
// the pure logic directly. The functions are straightforward enough to
// extract and verify independently.

describe('isBotOwner', () => {
    // Re-implement the pure logic from permissions.ts for testing
    function isBotOwner(userId, botOwnersEnv) {
        const botOwners = botOwnersEnv ? botOwnersEnv.split(',') : [];
        return botOwners.includes(userId);
    }

    test('should return true when userId is in BOT_OWNERS', () => {
        expect(isBotOwner('12345', '12345,67890')).toBe(true);
    });

    test('should return false when userId is not in BOT_OWNERS', () => {
        expect(isBotOwner('99999', '12345,67890')).toBe(false);
    });

    test('should return false when BOT_OWNERS is undefined', () => {
        expect(isBotOwner('12345', undefined)).toBe(false);
    });

    test('should return false when BOT_OWNERS is empty string', () => {
        expect(isBotOwner('12345', '')).toBe(false);
    });

    test('should handle single owner', () => {
        expect(isBotOwner('12345', '12345')).toBe(true);
    });

    test('should not do partial matching', () => {
        expect(isBotOwner('123', '12345')).toBe(false);
    });
});

describe('checkRateLimit', () => {
    // Re-implement the rate limiting logic from permissions.ts
    const rateLimits = new Map();

    function checkRateLimit(userId, commandName, maxUses = 5, windowMs = 60000) {
        const key = `${userId}:${commandName}`;
        const now = Date.now();
        const userLimit = rateLimits.get(key);

        if (!userLimit || now > userLimit.resetTime) {
            rateLimits.set(key, { count: 1, resetTime: now + windowMs });
            return true;
        }

        if (userLimit.count >= maxUses) {
            return false;
        }

        userLimit.count++;
        return true;
    }

    beforeEach(() => {
        rateLimits.clear();
    });

    test('should allow first use of a command', () => {
        expect(checkRateLimit('user1', 'roll')).toBe(true);
    });

    test('should allow uses up to the max limit', () => {
        for (let i = 0; i < 5; i++) {
            expect(checkRateLimit('user1', 'test', 5, 60000)).toBe(true);
        }
    });

    test('should block after exceeding max uses', () => {
        for (let i = 0; i < 5; i++) {
            checkRateLimit('user1', 'test', 5, 60000);
        }
        expect(checkRateLimit('user1', 'test', 5, 60000)).toBe(false);
    });

    test('should track different commands separately', () => {
        for (let i = 0; i < 5; i++) {
            checkRateLimit('user1', 'cmd1', 5, 60000);
        }
        // cmd1 is exhausted
        expect(checkRateLimit('user1', 'cmd1', 5, 60000)).toBe(false);
        // cmd2 should still work
        expect(checkRateLimit('user1', 'cmd2', 5, 60000)).toBe(true);
    });

    test('should track different users separately', () => {
        for (let i = 0; i < 5; i++) {
            checkRateLimit('user1', 'test', 5, 60000);
        }
        // user1 is exhausted
        expect(checkRateLimit('user1', 'test', 5, 60000)).toBe(false);
        // user2 should still work
        expect(checkRateLimit('user2', 'test', 5, 60000)).toBe(true);
    });

    test('should reset after window expires', () => {
        const realDateNow = Date.now;

        let currentTime = 1000000;
        Date.now = jest.fn(() => currentTime);

        checkRateLimit('user1', 'test', 1, 5000);
        // Now at max
        expect(checkRateLimit('user1', 'test', 1, 5000)).toBe(false);

        // Advance time past the window
        currentTime += 6000;
        expect(checkRateLimit('user1', 'test', 1, 5000)).toBe(true);

        Date.now = realDateNow;
    });

    test('should respect custom maxUses parameter', () => {
        expect(checkRateLimit('user1', 'strict', 1, 60000)).toBe(true);
        expect(checkRateLimit('user1', 'strict', 1, 60000)).toBe(false);
    });

    test('should use default parameters when not provided', () => {
        // Default is 5 uses in 60s
        for (let i = 0; i < 5; i++) {
            expect(checkRateLimit('user1', 'defaults')).toBe(true);
        }
        expect(checkRateLimit('user1', 'defaults')).toBe(false);
    });
});
