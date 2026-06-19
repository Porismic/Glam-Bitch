// Test pure utility functions from fun.js:
// - hexToHsl (color conversion)
// - handleChoose option parsing logic
// - handleRandomNumber validation logic

// Re-implement hexToHsl from fun.js for testing
function hexToHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;

    if (max === min) {
        h = s = 0; // achromatic
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }

    return {
        h: Math.round(h * 360),
        s: Math.round(s * 100),
        l: Math.round(l * 100)
    };
}

// Re-implement option parsing logic from handleChoose
function parseChooseOptions(optionsString) {
    return optionsString.split(',').map(option => option.trim()).filter(option => option.length > 0);
}

// Re-implement random number validation from handleRandomNumber
function validateRandomNumberRange(min, max) {
    if (min >= max) return { valid: false, error: 'min must be less than max' };
    if (max - min > 1000000) return { valid: false, error: 'range too large' };
    return { valid: true };
}

describe('hexToHsl', () => {
    test('should convert pure red (255, 0, 0)', () => {
        const result = hexToHsl(255, 0, 0);
        expect(result.h).toBe(0);
        expect(result.s).toBe(100);
        expect(result.l).toBe(50);
    });

    test('should convert pure green (0, 255, 0)', () => {
        const result = hexToHsl(0, 255, 0);
        expect(result.h).toBe(120);
        expect(result.s).toBe(100);
        expect(result.l).toBe(50);
    });

    test('should convert pure blue (0, 0, 255)', () => {
        const result = hexToHsl(0, 0, 255);
        expect(result.h).toBe(240);
        expect(result.s).toBe(100);
        expect(result.l).toBe(50);
    });

    test('should convert white (255, 255, 255)', () => {
        const result = hexToHsl(255, 255, 255);
        expect(result.h).toBe(0);
        expect(result.s).toBe(0);
        expect(result.l).toBe(100);
    });

    test('should convert black (0, 0, 0)', () => {
        const result = hexToHsl(0, 0, 0);
        expect(result.h).toBe(0);
        expect(result.s).toBe(0);
        expect(result.l).toBe(0);
    });

    test('should convert grey (128, 128, 128)', () => {
        const result = hexToHsl(128, 128, 128);
        expect(result.h).toBe(0);
        expect(result.s).toBe(0);
        expect(result.l).toBe(50);
    });

    test('should convert yellow (255, 255, 0)', () => {
        const result = hexToHsl(255, 255, 0);
        expect(result.h).toBe(60);
        expect(result.s).toBe(100);
        expect(result.l).toBe(50);
    });

    test('should convert cyan (0, 255, 255)', () => {
        const result = hexToHsl(0, 255, 255);
        expect(result.h).toBe(180);
        expect(result.s).toBe(100);
        expect(result.l).toBe(50);
    });

    test('should convert magenta (255, 0, 255)', () => {
        const result = hexToHsl(255, 0, 255);
        expect(result.h).toBe(300);
        expect(result.s).toBe(100);
        expect(result.l).toBe(50);
    });

    test('should handle mid-range color (100, 150, 200)', () => {
        const result = hexToHsl(100, 150, 200);
        expect(result.h).toBe(210);
        expect(result.s).toBeGreaterThan(0);
        expect(result.l).toBeGreaterThan(0);
        expect(result.l).toBeLessThan(100);
    });

    test('should return integer values', () => {
        const result = hexToHsl(123, 45, 67);
        expect(Number.isInteger(result.h)).toBe(true);
        expect(Number.isInteger(result.s)).toBe(true);
        expect(Number.isInteger(result.l)).toBe(true);
    });

    test('should keep hue in [0, 360] range', () => {
        for (let i = 0; i < 20; i++) {
            const r = Math.floor(Math.random() * 256);
            const g = Math.floor(Math.random() * 256);
            const b = Math.floor(Math.random() * 256);
            const result = hexToHsl(r, g, b);
            expect(result.h).toBeGreaterThanOrEqual(0);
            expect(result.h).toBeLessThanOrEqual(360);
        }
    });

    test('should keep saturation in [0, 100] range', () => {
        for (let i = 0; i < 20; i++) {
            const r = Math.floor(Math.random() * 256);
            const g = Math.floor(Math.random() * 256);
            const b = Math.floor(Math.random() * 256);
            const result = hexToHsl(r, g, b);
            expect(result.s).toBeGreaterThanOrEqual(0);
            expect(result.s).toBeLessThanOrEqual(100);
        }
    });

    test('should keep lightness in [0, 100] range', () => {
        for (let i = 0; i < 20; i++) {
            const r = Math.floor(Math.random() * 256);
            const g = Math.floor(Math.random() * 256);
            const b = Math.floor(Math.random() * 256);
            const result = hexToHsl(r, g, b);
            expect(result.l).toBeGreaterThanOrEqual(0);
            expect(result.l).toBeLessThanOrEqual(100);
        }
    });
});

describe('parseChooseOptions', () => {
    test('should split comma-separated options', () => {
        const result = parseChooseOptions('pizza, pasta, salad');
        expect(result).toEqual(['pizza', 'pasta', 'salad']);
    });

    test('should trim whitespace from options', () => {
        const result = parseChooseOptions('  a  ,  b  ,  c  ');
        expect(result).toEqual(['a', 'b', 'c']);
    });

    test('should filter out empty options from trailing commas', () => {
        const result = parseChooseOptions('a, b, ,, c');
        expect(result).toEqual(['a', 'b', 'c']);
    });

    test('should handle single option', () => {
        const result = parseChooseOptions('only one');
        expect(result).toEqual(['only one']);
    });

    test('should handle options without spaces', () => {
        const result = parseChooseOptions('a,b,c');
        expect(result).toEqual(['a', 'b', 'c']);
    });

    test('should return empty array for empty string', () => {
        const result = parseChooseOptions('');
        expect(result).toEqual([]);
    });

    test('should handle options with special characters', () => {
        const result = parseChooseOptions('option 1!, option 2?, option 3.');
        expect(result).toEqual(['option 1!', 'option 2?', 'option 3.']);
    });
});

describe('validateRandomNumberRange', () => {
    test('should accept valid range', () => {
        expect(validateRandomNumberRange(1, 100)).toEqual({ valid: true });
    });

    test('should reject when min equals max', () => {
        const result = validateRandomNumberRange(5, 5);
        expect(result.valid).toBe(false);
    });

    test('should reject when min is greater than max', () => {
        const result = validateRandomNumberRange(100, 1);
        expect(result.valid).toBe(false);
    });

    test('should reject range exceeding 1,000,000', () => {
        const result = validateRandomNumberRange(0, 1000001);
        expect(result.valid).toBe(false);
    });

    test('should accept range of exactly 1,000,000', () => {
        expect(validateRandomNumberRange(0, 1000000)).toEqual({ valid: true });
    });

    test('should handle negative numbers', () => {
        expect(validateRandomNumberRange(-100, 100)).toEqual({ valid: true });
    });

    test('should handle zero', () => {
        expect(validateRandomNumberRange(0, 1)).toEqual({ valid: true });
    });
});
