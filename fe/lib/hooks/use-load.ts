import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';

/** Loads data when `deps` change, ignoring answers that arrive after a newer request. */
export function useLoad<T>(load: () => Promise<T>, deps: DependencyList, refreshMs?: number) {
    const [data, setData] = useState<T | null>(null);
    const [failed, setFailed] = useState(false);
    const latest = useRef(0);

    // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
    const reload = useCallback(async () => {
        const request = ++latest.current;
        try {
            const result = await load();
            if (request !== latest.current) return;
            setData(result);
            setFailed(false);
        } catch {
            if (request === latest.current) setFailed(true);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    useEffect(() => {
        const counter = latest;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request resolves
        void reload();
        const timer = refreshMs ? setInterval(() => void reload(), refreshMs) : undefined;
        return () => {
            counter.current++;
            clearInterval(timer);
        };
    }, [reload, refreshMs]);

    return { data, failed, reload };
}
