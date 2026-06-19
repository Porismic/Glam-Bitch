const fs = require('fs');
const path = require('path');

// Create logs directory if it doesn't exist
const logsDir = path.join(__dirname, '..', 'logs');
if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
}

// Log file paths
const logFile = path.join(logsDir, 'bot.log');
const errorLogFile = path.join(logsDir, 'error.log');

/**
 * Format timestamp for logging
 * @returns {string} - Formatted timestamp
 */
function getTimestamp() {
    return new Date().toISOString();
}

/**
 * Format log message
 * @param {string} level - Log level
 * @param {string} message - Log message
 * @returns {string} - Formatted log message
 */
function formatMessage(level, message) {
    return `[${getTimestamp()}] [${level.toUpperCase()}]: ${message}`;
}

/**
 * Write log to file
 * @param {string} filename - Log file path
 * @param {string} message - Log message
 */
function writeToFile(filename, message) {
    try {
        fs.appendFileSync(filename, message + '\n', 'utf8');
    } catch (error) {
        console.error('Failed to write to log file:', error);
    }
}

/**
 * Log info message
 * @param {string} message - Message to log
 * @param {...any} args - Additional arguments
 */
function info(message, ...args) {
    const logMessage = args.length > 0 ? `${message} ${args.map(arg => 
        typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
    ).join(' ')}` : message;
    
    const formattedMessage = formatMessage('info', logMessage);
    
    console.log('\x1b[36m%s\x1b[0m', formattedMessage); // Cyan color for info
    writeToFile(logFile, formattedMessage);
}

/**
 * Log warning message
 * @param {string} message - Message to log
 * @param {...any} args - Additional arguments
 */
function warn(message, ...args) {
    const logMessage = args.length > 0 ? `${message} ${args.map(arg => 
        typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
    ).join(' ')}` : message;
    
    const formattedMessage = formatMessage('warn', logMessage);
    
    console.warn('\x1b[33m%s\x1b[0m', formattedMessage); // Yellow color for warnings
    writeToFile(logFile, formattedMessage);
}

/**
 * Log error message
 * @param {string} message - Message to log
 * @param {...any} args - Additional arguments (can include Error objects)
 */
function error(message, ...args) {
    let logMessage = message;
    
    if (args.length > 0) {
        const formattedArgs = args.map(arg => {
            if (arg instanceof Error) {
                return `${arg.message}\nStack: ${arg.stack}`;
            }
            return typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg);
        });
        logMessage = `${message} ${formattedArgs.join(' ')}`;
    }
    
    const formattedMessage = formatMessage('error', logMessage);
    
    console.error('\x1b[31m%s\x1b[0m', formattedMessage); // Red color for errors
    writeToFile(logFile, formattedMessage);
    writeToFile(errorLogFile, formattedMessage);
}

/**
 * Log debug message (only in development)
 * @param {string} message - Message to log
 * @param {...any} args - Additional arguments
 */
function debug(message, ...args) {
    if (process.env.NODE_ENV === 'development' || process.env.DEBUG === 'true') {
        const logMessage = args.length > 0 ? `${message} ${args.map(arg => 
            typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
        ).join(' ')}` : message;
        
        const formattedMessage = formatMessage('debug', logMessage);
        
        console.log('\x1b[35m%s\x1b[0m', formattedMessage); // Magenta color for debug
        writeToFile(logFile, formattedMessage);
    }
}

/**
 * Log success message
 * @param {string} message - Message to log
 * @param {...any} args - Additional arguments
 */
function success(message, ...args) {
    const logMessage = args.length > 0 ? `${message} ${args.map(arg => 
        typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
    ).join(' ')}` : message;
    
    const formattedMessage = formatMessage('success', logMessage);
    
    console.log('\x1b[32m%s\x1b[0m', formattedMessage); // Green color for success
    writeToFile(logFile, formattedMessage);
}

/**
 * Clear log files
 */
function clearLogs() {
    try {
        if (fs.existsSync(logFile)) {
            fs.writeFileSync(logFile, '', 'utf8');
        }
        if (fs.existsSync(errorLogFile)) {
            fs.writeFileSync(errorLogFile, '', 'utf8');
        }
        info('Log files cleared');
    } catch (error) {
        console.error('Failed to clear log files:', error);
    }
}

/**
 * Get log file stats
 * @returns {object} - Log file statistics
 */
function getLogStats() {
    try {
        const stats = {};
        
        if (fs.existsSync(logFile)) {
            const logFileStats = fs.statSync(logFile);
            stats.logFile = {
                size: logFileStats.size,
                created: logFileStats.birthtime,
                modified: logFileStats.mtime
            };
        }
        
        if (fs.existsSync(errorLogFile)) {
            const errorLogFileStats = fs.statSync(errorLogFile);
            stats.errorLogFile = {
                size: errorLogFileStats.size,
                created: errorLogFileStats.birthtime,
                modified: errorLogFileStats.mtime
            };
        }
        
        return stats;
    } catch (error) {
        console.error('Failed to get log stats:', error);
        return {};
    }
}

/**
 * Archive old logs (rotate logs)
 */
function rotateLogs() {
    try {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        
        if (fs.existsSync(logFile)) {
            const archiveFile = path.join(logsDir, `bot-${timestamp}.log`);
            fs.renameSync(logFile, archiveFile);
            info(`Log file archived as ${archiveFile}`);
        }
        
        if (fs.existsSync(errorLogFile)) {
            const archiveErrorFile = path.join(logsDir, `error-${timestamp}.log`);
            fs.renameSync(errorLogFile, archiveErrorFile);
            info(`Error log file archived as ${archiveErrorFile}`);
        }
    } catch (error) {
        console.error('Failed to rotate logs:', error);
    }
}

module.exports = {
    info,
    warn,
    error,
    debug,
    success,
    clearLogs,
    getLogStats,
    rotateLogs
};
