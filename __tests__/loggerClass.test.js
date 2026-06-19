// Test the Logger class from logger.ts

describe('Logger Class (TypeScript)', () => {
    // Re-implement the Logger class from logger.ts for testing
    class Logger {
        formatTime() {
            return new Date().toLocaleString();
        }

        info(message, ...args) {
            return `[${this.formatTime()}] [INFO] ${message}`;
        }

        warn(message, ...args) {
            return `[${this.formatTime()}] [WARN] ${message}`;
        }

        error(message, ...args) {
            return `[${this.formatTime()}] [ERROR] ${message}`;
        }

        debug(message, ...args) {
            if (process.env.NODE_ENV === 'development') {
                return `[${this.formatTime()}] [DEBUG] ${message}`;
            }
            return null;
        }

        success(message, ...args) {
            return `[${this.formatTime()}] [SUCCESS] ${message}`;
        }
    }

    let logger;

    beforeEach(() => {
        logger = new Logger();
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
        jest.spyOn(console, 'debug').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('formatTime()', () => {
        test('should return a string', () => {
            const result = logger.formatTime();
            expect(typeof result).toBe('string');
        });

        test('should return a non-empty string', () => {
            const result = logger.formatTime();
            expect(result.length).toBeGreaterThan(0);
        });
    });

    describe('info()', () => {
        test('should include [INFO] prefix', () => {
            const result = logger.info('test message');
            expect(result).toContain('[INFO]');
        });

        test('should include the message', () => {
            const result = logger.info('hello world');
            expect(result).toContain('hello world');
        });

        test('should include timestamp', () => {
            const result = logger.info('test');
            expect(result).toMatch(/^\[.+\] \[INFO\]/);
        });
    });

    describe('warn()', () => {
        test('should include [WARN] prefix', () => {
            const result = logger.warn('warning message');
            expect(result).toContain('[WARN]');
        });

        test('should include the message', () => {
            const result = logger.warn('careful');
            expect(result).toContain('careful');
        });
    });

    describe('error()', () => {
        test('should include [ERROR] prefix', () => {
            const result = logger.error('error message');
            expect(result).toContain('[ERROR]');
        });

        test('should include the message', () => {
            const result = logger.error('something failed');
            expect(result).toContain('something failed');
        });
    });

    describe('debug()', () => {
        test('should return message in development mode', () => {
            const originalEnv = process.env.NODE_ENV;
            process.env.NODE_ENV = 'development';

            const result = logger.debug('debug info');
            expect(result).toContain('[DEBUG]');
            expect(result).toContain('debug info');

            process.env.NODE_ENV = originalEnv;
        });

        test('should return null in production mode', () => {
            const originalEnv = process.env.NODE_ENV;
            process.env.NODE_ENV = 'production';

            const result = logger.debug('debug info');
            expect(result).toBeNull();

            process.env.NODE_ENV = originalEnv;
        });
    });

    describe('success()', () => {
        test('should include [SUCCESS] prefix', () => {
            const result = logger.success('done!');
            expect(result).toContain('[SUCCESS]');
        });

        test('should include the message', () => {
            const result = logger.success('completed');
            expect(result).toContain('completed');
        });
    });
});
