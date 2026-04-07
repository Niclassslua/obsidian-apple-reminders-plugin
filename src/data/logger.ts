const PREFIX = 'AppleReminders';

export const Logger = (() => {
    let debugEnabled = false;
    let statusBarFn: (msg: string, disappearIn?: number) => void = () => {};

    const setDebugMode = (enabled: boolean) => {
        debugEnabled = enabled;
        if (enabled) {
            console.log(
                `%c[${PREFIX}][INFO] Debug mode ENABLED`,
                'color: #4CAF50; font-weight: bold',
            );
        }
    };

    const isDebugEnabled = () => debugEnabled;

    const setStatusBarLogger = (fn: (msg: string, disappearIn?: number) => void) => {
        statusBarFn = fn;
    };

    const debug = (context: string, message: string, data?: unknown) => {
        if (!debugEnabled) return;
        const tag = `[${PREFIX}][DEBUG][${context}]`;
        if (data !== undefined) {
            console.log(`%c${tag} ${message}`, 'color: #90CAF9', data);
        } else {
            console.log(`%c${tag} ${message}`, 'color: #90CAF9');
        }
    };

    const info = (context: string, message: string, statusBar?: { text: string; disappearIn?: number }) => {
        if (debugEnabled) {
            const tag = `[${PREFIX}][INFO][${context}]`;
            console.log(`%c${tag} ${message}`, 'color: #4CAF50');
        }
        if (statusBar) {
            statusBarFn(statusBar.text, statusBar.disappearIn);
        }
    };

    const error = (context: string, message: string, err?: unknown) => {
        const tag = `[${PREFIX}][ERROR][${context}]`;
        if (err !== undefined) {
            console.error(`${tag} ${message}`, err);
        } else {
            console.error(`${tag} ${message}`);
        }
    };

    return {
        setDebugMode,
        isDebugEnabled,
        setStatusBarLogger,
        debug,
        info,
        error,
    };
})();
