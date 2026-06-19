const fs = require('fs');
const path = require('path');

// We need to mock the file system operations and test the logger's
// pure formatting logic. The logger.js module runs side-effects on load
// (creates logs dir), so we mock fs before requiring it.

jest.mock('fs', () => {
    const actual = jest.requireActual('fs');
    return {
        ...actual,
        existsSync: jest.fn().mockReturnValue(true),
        mkdirSync: jest.fn(),
        appendFileSync: jest.fn(),
        writeFileSync: jest.fn(),
        statSync: jest.fn().mockReturnValue({
            size: 1024,
            birthtime: new Date('2025-01-01'),
            mtime: new Date('2025-06-01'),
        }),
        renameSync: jest.fn(),
    };
});

// The logger.js uses __dirname-relative paths and requires('../database/init')
// etc. We must adjust so it can be loaded from the repo root.
// Since logger.js uses path.join(__dirname, '..', 'logs'), we need to
// set up the require path. But the file is in repo root, so __dirname 
// would be the repo root. Let's just load it directly.

let logger;

beforeAll(() => {
    // Suppress console output during tests
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});

    logger = require('../logger.js');
});

afterAll(() => {
    jest.restoreAllMocks();
});

describe('Logger Module', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Re-suppress console after clearAllMocks
        jest.spyOn(console, 'log').mockImplementation(() => {});
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    describe('info()', () => {
        test('should log info message and write to log file', () => {
            logger.info('test info message');

            expect(console.log).toHaveBeenCalled();
            expect(fs.appendFileSync).toHaveBeenCalledTimes(1);

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('[INFO]');
            expect(writtenMsg).toContain('test info message');
        });

        test('should format object arguments as JSON', () => {
            logger.info('test with object', { key: 'value' });

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('[INFO]');
            expect(writtenMsg).toContain('key');
            expect(writtenMsg).toContain('value');
        });

        test('should handle multiple string arguments', () => {
            logger.info('message', 'arg1', 'arg2');

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('arg1');
            expect(writtenMsg).toContain('arg2');
        });
    });

    describe('warn()', () => {
        test('should log warning message and write to log file', () => {
            logger.warn('test warning');

            expect(console.warn).toHaveBeenCalled();
            expect(fs.appendFileSync).toHaveBeenCalledTimes(1);

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('[WARN]');
            expect(writtenMsg).toContain('test warning');
        });
    });

    describe('error()', () => {
        test('should log error message to both log and error files', () => {
            logger.error('test error');

            expect(console.error).toHaveBeenCalled();
            // error() writes to both logFile and errorLogFile
            expect(fs.appendFileSync).toHaveBeenCalledTimes(2);

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('[ERROR]');
            expect(writtenMsg).toContain('test error');
        });

        test('should format Error objects with stack trace', () => {
            const err = new Error('something broke');
            logger.error('error occurred:', err);

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('something broke');
            expect(writtenMsg).toContain('Stack:');
        });
    });

    describe('debug()', () => {
        test('should not log in production mode', () => {
            const originalEnv = process.env.NODE_ENV;
            const originalDebug = process.env.DEBUG;
            process.env.NODE_ENV = 'production';
            delete process.env.DEBUG;

            logger.debug('debug message');

            expect(fs.appendFileSync).not.toHaveBeenCalled();

            process.env.NODE_ENV = originalEnv;
            if (originalDebug !== undefined) process.env.DEBUG = originalDebug;
        });

        test('should log when NODE_ENV is development', () => {
            const originalEnv = process.env.NODE_ENV;
            process.env.NODE_ENV = 'development';

            logger.debug('debug message');

            expect(fs.appendFileSync).toHaveBeenCalledTimes(1);
            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('[DEBUG]');

            process.env.NODE_ENV = originalEnv;
        });

        test('should log when DEBUG env var is true', () => {
            const originalEnv = process.env.NODE_ENV;
            const originalDebug = process.env.DEBUG;
            process.env.NODE_ENV = 'production';
            process.env.DEBUG = 'true';

            logger.debug('debug with flag');

            expect(fs.appendFileSync).toHaveBeenCalledTimes(1);

            process.env.NODE_ENV = originalEnv;
            if (originalDebug !== undefined) {
                process.env.DEBUG = originalDebug;
            } else {
                delete process.env.DEBUG;
            }
        });
    });

    describe('success()', () => {
        test('should log success message and write to log file', () => {
            logger.success('operation complete');

            expect(console.log).toHaveBeenCalled();
            expect(fs.appendFileSync).toHaveBeenCalledTimes(1);

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toContain('[SUCCESS]');
            expect(writtenMsg).toContain('operation complete');
        });
    });

    describe('clearLogs()', () => {
        test('should clear both log files', () => {
            fs.existsSync.mockReturnValue(true);

            logger.clearLogs();

            expect(fs.writeFileSync).toHaveBeenCalledTimes(2);
        });

        test('should handle missing log files gracefully', () => {
            fs.existsSync.mockReturnValue(false);

            expect(() => logger.clearLogs()).not.toThrow();
        });
    });

    describe('getLogStats()', () => {
        test('should return stats for existing log files', () => {
            fs.existsSync.mockReturnValue(true);
            fs.statSync.mockReturnValue({
                size: 2048,
                birthtime: new Date('2025-01-01'),
                mtime: new Date('2025-06-01'),
            });

            const stats = logger.getLogStats();

            expect(stats).toHaveProperty('logFile');
            expect(stats.logFile.size).toBe(2048);
        });

        test('should return empty object when no log files exist', () => {
            fs.existsSync.mockReturnValue(false);

            const stats = logger.getLogStats();

            expect(stats).toEqual({});
        });
    });

    describe('rotateLogs()', () => {
        test('should rename log files with timestamp', () => {
            fs.existsSync.mockReturnValue(true);

            logger.rotateLogs();

            expect(fs.renameSync).toHaveBeenCalled();
        });
    });

    describe('message formatting', () => {
        test('should include ISO timestamp in log messages', () => {
            logger.info('timestamp test');

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            // ISO format: YYYY-MM-DDTHH:MM:SS.sssZ
            expect(writtenMsg).toMatch(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
        });

        test('should uppercase the log level', () => {
            logger.info('level test');

            const writtenMsg = fs.appendFileSync.mock.calls[0][1];
            expect(writtenMsg).toMatch(/\[INFO\]/);
        });
    });
});
