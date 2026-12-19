/*
 * @nevware21/chromacon
 * https://github.com/nevware21/chromacon
 *
 * Copyright (c) 2025 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrFindIndex, arrForEach, arrMap, getGlobal, getInst, isNode, objToString, scheduleTimeout, setTimeoutOverrides } from "@nevware21/ts-utils";
import { createAsyncPromise, createTimeoutPromise, IPromise, setCreatePromiseImpl } from "@nevware21/ts-async";
import {
    red, setTheme, getTheme, registerTheme, requestTheme, ANSI_THEME, ITheme,
    setColorLevel, getColorLevel, setColorDetector, ColorLevel, ThemeDoneFn
} from "../../../src/index";
import { requestTheme as requestThemeStub } from "../../../src/request";
import { _addThemeActivator } from "../../../src/internal/themeRegistry";
import { _activateTheme, _resetActiveTheme } from "../../../src/theme/_activeTheme";

// The shared registry on the global object, used by every copy of chromacon and the theme packages
const REGISTRY_NAME = "__nevware21$chromacon$themes$1";

interface ITestRegistry {
    t: { [key: string]: ITheme };
    l: Array<{ k: string, a?: (key: string | null) => boolean, n: (key?: string) => void, c: () => void }>;
    g: string | null;
    a: Array<{ deref(): ((key: string | null) => boolean) | undefined }>;
}

function _registry(): ITestRegistry {
    return (getGlobal() as any)[REGISTRY_NAME];
}

// The activators of the loaded copies of chromacon, from the references that the registry keeps
function _activators(): Array<((key: string | null) => boolean) | undefined> {
    return arrMap(_registry().a, (ref) => ref.deref());
}

// Remove the reference to the activator (of a copy of chromacon that a test added)
function _removeActivator(activator: (key: string | null) => boolean) {
    let idx = arrFindIndex(_registry().a, (ref) => ref.deref() === activator);
    assert.notEqual(idx, -1);
    _registry().a.splice(idx, 1);
}

// The message of the reason that a request failed with, which is unknown (see ThemeDoneFn)
function _message(reason: unknown): any {
    return reason && (reason as Error).message;
}

// The number of pending theme requests, the registry is only created when chromacon (or a request) first uses it
function _pendingCount(): number {
    let registry = _registry();
    return registry ? registry.l.length : 0;
}

// Check that the test didn't leave a theme request pending, only when it passed: a test that failed may leave one, and
// a failing afterEach would skip the rest of the tests of its suite
function _checkPending(ctx: Mocha.Context, left: number, pending: number) {
    if (ctx.currentTest && ctx.currentTest.state === "passed") {
        assert.equal(left, pending);
    }
}

// Run the callback as if chromacon is not loaded (without the activators of the loaded copies), then "load"
// chromacon by restoring the activators and notifying the pending requests (as a copy of chromacon does)
function _beforeLoad(cb: () => void) {
    let activators = _registry().a.splice(0, _registry().a.length);
    try {
        cb();
    } finally {
        arrForEach(activators, (activator) => {
            _registry().a.push(activator);
        });
    }

    arrForEach(_registry().l.slice(), (request) => {
        request.n();
    });
}

function createTheme(tag: string): ITheme {
    return {
        colorLevel: ColorLevel.Basic,
        getFormatter: () => ({
            format: (value: string) => "[" + tag + ":" + value + "]",
            toString: () => "[" + tag + "]"
        })
    };
}

describe("Themes", () => {
    const MINE = createTheme("mine");
    const LATER = createTheme("later");
    let pending: number;

    beforeEach(() => {
        pending = _pendingCount();
    });

    afterEach(function () {
        // The requests that the test left pending, before setTheme() cancels them
        let left = _pendingCount();
        registerTheme("mine", null);
        registerTheme("later", null);
        registerTheme("ansi", null);
        setTheme();
        setColorLevel(ColorLevel.AutoDetect);
        setColorDetector();
        _checkPending(this, left, pending);
    });

    describe("setTheme / getTheme", () => {
        it("should default to the ANSI theme", () => {
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should export a frozen ANSI theme (a registered theme is shared), which a copy can change", () => {
            assert.isTrue(Object.isFrozen(ANSI_THEME));

            // A copy with its own color level, registered with its own name, which starts at that level (whatever level
            // the environment supports)
            registerTheme("ansi-basic", { ...ANSI_THEME, colorLevel: ColorLevel.Basic });
            try {
                assert.isTrue(setTheme("ansi-basic"));
                assert.equal(getColorLevel(), ColorLevel.Basic);
                assert.equal(red("x"), "\x1b[31mx\x1b[39m");
                assert.isTrue(Object.isFrozen(ANSI_THEME));
                assert.equal(ANSI_THEME.colorLevel, undefined);
            } finally {
                registerTheme("ansi-basic", null);
            }
        });

        it("should set the theme by object or name", () => {
            registerTheme("mine", MINE);
            assert.isTrue(setTheme(MINE));
            assert.equal(getTheme(), MINE);

            assert.isTrue(setTheme("ansi"));
            assert.equal(getTheme(), ANSI_THEME);

            assert.isTrue(setTheme("MINE"));
            assert.equal(getTheme(), MINE);

            assert.isTrue(setTheme());
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should use the default theme when the named theme is not available", () => {
            registerTheme("mine", MINE);
            setTheme("mine");
            assert.isFalse(setTheme("unknown"));
            assert.equal(getTheme(), ANSI_THEME);

            setTheme("mine");
            assert.isFalse(setTheme("toString"));
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should not change the theme for a value that is not a theme or a name", () => {
            setTheme(MINE);
            assert.isFalse(setTheme(5 as any));
            assert.isFalse(setTheme(true as any));
            assert.isFalse(setTheme([] as any));
            assert.isFalse(setTheme({ getFormatter: "undefined" } as any));
            assert.equal(getTheme(), MINE);
        });

        it("should switch existing colors between themes", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");

            setTheme(MINE);
            assert.equal(red("x"), "[mine:x]");
            assert.equal("" + red, "[mine]");

            setTheme();
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");
        });

        it("should keep the color level when setting the active theme again", () => {
            setTheme(MINE);
            setColorLevel(ColorLevel.None);
            setTheme(MINE);
            assert.equal(getColorLevel(), ColorLevel.None);
            assert.equal(red("x"), "x");
        });

        it("should replace and restore the built-in ansi theme", () => {
            registerTheme("ansi", MINE);
            assert.isTrue(setTheme("ansi"));
            assert.equal(getTheme(), MINE);

            registerTheme("ansi", null);
            assert.isTrue(setTheme("ansi"));
            assert.equal(getTheme(), ANSI_THEME);
        });
    });

    describe("registerTheme", () => {
        afterEach(() => {
            registerTheme("__proto__", null);
            registerTheme("constructor", null);
        });

        it("should support any theme name", () => {
            registerTheme("__proto__", MINE);
            assert.isTrue(setTheme("__proto__"));
            assert.equal(getTheme(), MINE);

            assert.isFalse(setTheme("constructor"));
            registerTheme("constructor", MINE);
            assert.isTrue(setTheme("Constructor"));
        });

        it("should ignore a name that is not a string", () => {
            registerTheme(undefined as any, MINE);
            registerTheme(null as any, null);
            assert.isFalse(setTheme("undefined"));
        });

        it("should only register the theme objects", () => {
            registerTheme("mine", 5 as any);
            assert.isFalse(setTheme("mine"));

            // Any other value is ignored (including undefined, and a theme with a function that is not a function),
            // only null removes the theme
            registerTheme("mine", MINE);
            registerTheme("mine", "ansi" as any);
            registerTheme("mine", [] as any);
            registerTheme("mine", 5 as any);
            registerTheme("mine", undefined as any);
            registerTheme("mine", { getFormatter: 42 } as any);
            registerTheme("mine", { getFormatter: "undefined" } as any);
            registerTheme("mine", { detector: "x" } as any);
            registerTheme("mine", { formatText: {} } as any);
            assert.isTrue(setTheme("mine"));
            assert.equal(getTheme(), MINE);

            registerTheme("mine", null);
            assert.isFalse(setTheme("mine"));
        });

        it("should share the registered themes via the global object", () => {
            // A theme registered by another copy of chromacon (e.g. a theme's self-contained bundle)
            registerTheme("mine", MINE);
            assert.equal(_registry().t["$mine"], MINE);

            _registry().t["$later"] = LATER;
            assert.isTrue(setTheme("later"));
            assert.equal(getTheme(), LATER);
        });
    });

    describe("custom themes", () => {
        it("should call the functions of a theme with the theme as this", () => {
            class LevelTheme implements ITheme {
                public level = ColorLevel.None;
                public tag = "level";

                public detector(): ColorLevel {
                    return this.level;
                }

                public getFormatter() {
                    let tag = this.tag;
                    return {
                        format: (value: string) => "[" + tag + ":" + value + "]",
                        toString: () => "[" + tag + "]"
                    };
                }

                public formatText(value: string) {
                    return "(" + this.tag + ":" + value + ")";
                }
            }

            let theme = new LevelTheme();
            assert.isTrue(setTheme(theme));
            assert.equal(getColorLevel(), ColorLevel.None);
            assert.equal(red("x"), "(level:x)");

            theme.level = ColorLevel.Ansi256;
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Ansi256);
            assert.equal(red("x"), "[level:x]");

            // Also when it's used again after a detector is removed
            setColorDetector(() => ColorLevel.Basic);
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Basic);
            setColorDetector();
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Ansi256);
        });

        it("should start at the theme's color level and only detect after AutoDetect", () => {
            let calls = 0;
            setTheme({
                colorLevel: ColorLevel.Basic,
                detector: () => {
                    calls++;
                    return ColorLevel.None;
                },
                getFormatter: () => ({
                    format: (value: string) => "[" + value + "]",
                    toString: () => ""
                })
            });

            assert.equal(getColorLevel(), ColorLevel.Basic);
            assert.equal(red("x"), "[x]");
            assert.equal(calls, 0);

            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.None);
            assert.equal(red("x"), "x");
            assert.isTrue(calls > 0);
        });

        it("should cap the detected and the set color levels at the theme's color level", () => {
            setTheme({ colorLevel: ColorLevel.Basic, detector: () => ColorLevel.Rgb });
            assert.equal(getColorLevel(), ColorLevel.Basic);

            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Basic);

            setColorLevel(ColorLevel.Rgb);
            assert.equal(getColorLevel(), ColorLevel.Basic);

            setColorLevel(ColorLevel.None);
            assert.equal(getColorLevel(), ColorLevel.None);
        });

        it("should use the default detection when the theme's detector returns an invalid level or throws", () => {
            setTheme({});
            let expected = getColorLevel();

            setTheme({ detector: () => 99 as ColorLevel });
            assert.equal(getColorLevel(), expected);

            setTheme({
                detector: () => {
                    throw new Error("Failed");
                }
            });
            assert.equal(getColorLevel(), expected);
        });

        it("should use the default detection again when setColorDetector is called without a detector", () => {
            setTheme({});
            let expected = getColorLevel();
            let other = expected === ColorLevel.Rgb ? ColorLevel.Basic : ColorLevel.Rgb;

            setColorDetector(() => other);
            setColorLevel();
            assert.equal(getColorLevel(), other);

            setColorDetector();
            setColorLevel();
            assert.equal(getColorLevel(), expected);
        });

        it("should use the theme's own detector again when setColorDetector is called without a detector", () => {
            setTheme({ detector: () => ColorLevel.Basic });
            assert.equal(getColorLevel(), ColorLevel.Basic);

            setColorDetector(() => ColorLevel.Ansi256);
            setColorLevel();
            assert.equal(getColorLevel(), ColorLevel.Ansi256);

            setColorDetector();
            setColorLevel();
            assert.equal(getColorLevel(), ColorLevel.Basic);
        });

        it("should not format without a getFormatter", () => {
            setTheme({ colorLevel: ColorLevel.Basic });
            assert.equal(red("x"), "x");
            assert.equal("" + red, "");
        });

        it("should retry the theme when its getFormatter throws after a color level change", () => {
            setTheme({
                colorLevel: ColorLevel.Rgb,
                getFormatter: (colorLevel: ColorLevel) => {
                    if (colorLevel === ColorLevel.Basic) {
                        throw new Error("No basic colors");
                    }

                    return {
                        format: (value: string) => "[" + colorLevel + ":" + value + "]",
                        toString: () => ""
                    };
                }
            });

            assert.equal(red("x"), "[3:x]");

            setColorLevel(ColorLevel.Basic);
            assert.throws(() => red("x"), "No basic colors");
            assert.throws(() => red("x"), "No basic colors");

            setColorLevel(ColorLevel.Ansi256);
            assert.equal(red("x"), "[2:x]");
        });

        it("should retry the theme when its getFormatter throws", () => {
            setColorLevel(ColorLevel.Basic);
            assert.equal(red("x"), "\x1b[31mx\x1b[39m");

            let calls = 0;
            setTheme({
                colorLevel: ColorLevel.Basic,
                getFormatter: () => {
                    calls++;
                    if (calls === 1) {
                        throw new Error("Not ready");
                    }

                    return {
                        format: (value: string) => "[" + value + "]",
                        toString: () => "["
                    };
                }
            });

            assert.throws(() => red("x"), "Not ready");
            assert.equal(red("x"), "[x]");
            assert.equal("" + red, "[");
            assert.equal(calls, 2);
        });
    });

    describe("requestTheme", () => {
        it("should use an available theme and call the doneCb synchronously", () => {
            registerTheme("mine", MINE);
            let notAvailable: string[] = [];
            let results: any[] = [];

            let result = requestTheme("mine", (name) => {
                notAvailable.push(name);
            }, (isAvailable, reason) => {
                results.push([isAvailable, reason]);
            });

            assert.equal(result, undefined);
            assert.deepEqual(results, [[true, undefined]]);
            assert.deepEqual(notAvailable, []);
            assert.equal(getTheme(), MINE);
        });

        it("should use an available theme and resolve the promise", () => {
            registerTheme("mine", MINE);
            let promise = requestTheme("mine");

            // Used before the request returns
            assert.equal(getTheme(), MINE);
            return promise;
        });

        it("should use the default theme until the requested theme is registered", () => {
            setTheme(MINE);
            let notAvailable: string[] = [];
            let results: any[] = [];

            requestTheme("later", (name) => {
                notAvailable.push(name);
            }, (isAvailable, reason) => {
                results.push([isAvailable, reason]);
            });

            assert.deepEqual(notAvailable, ["later"]);
            assert.deepEqual(results, []);
            assert.equal(getTheme(), ANSI_THEME);

            registerTheme("later", LATER);
            assert.deepEqual(results, [[true, undefined]]);
            assert.equal(getTheme(), LATER);
        });

        it("should resolve the promise when the requested theme is registered", () => {
            let promise = requestTheme("later").then(() => {
                assert.equal(getTheme(), LATER);
            });

            assert.equal(getTheme(), ANSI_THEME);
            registerTheme("later", LATER);
            return promise;
        });

        it("should use the theme registered by the notAvailableCb", () => {
            let results: any[] = [];
            requestTheme("later", () => {
                registerTheme("later", LATER);
            }, (isAvailable) => {
                results.push(isAvailable);
            });

            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), LATER);
        });

        it("should fail and keep the default theme when the notAvailableCb throws", () => {
            setTheme(MINE);
            let results: any[] = [];
            requestTheme("later", () => {
                throw new Error("Load failed");
            }, (isAvailable, reason) => {
                results.push([isAvailable, _message(reason)]);
            });

            assert.deepEqual(results, [[false, "Load failed"]]);
            assert.equal(getTheme(), ANSI_THEME);

            // Registering the theme later doesn't change the theme
            registerTheme("later", LATER);
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should return a ts-async promise, with its state", () => {
            registerTheme("mine", MINE);
            let promise = requestTheme("mine");

            assert.isFunction(promise.then);
            assert.equal(promise.state, "resolved");
            return promise;
        });

        it("should return a promise of the implementation that the app selected", () => {
            // ts-async's own promise, which is also used when the runtime doesn't have a native Promise
            let created: IPromise<any>[] = [];
            setCreatePromiseImpl((executor, timeout) => {
                let newPromise = createAsyncPromise(executor, timeout);
                created.push(newPromise);
                return newPromise;
            });

            let promise: IPromise<void>;
            try {
                promise = requestTheme("later");
            } finally {
                // Restore the default implementation
                setCreatePromiseImpl(null);
            }

            assert.equal(created.length, 1);
            assert.strictEqual(promise, created[0]);
            assert.equal(promise.state, "pending");
            assert.equal(getTheme(), ANSI_THEME);

            registerTheme("later", LATER);
            assert.equal(getTheme(), LATER);
            assert.equal(promise.state, "resolved");
            return promise;
        });

        it("should ignore a notAvailableCb result that is not a promise", () => {
            let results: any[] = [];
            requestTheme("later", () => {
                return "loading" as any;
            }, (isAvailable) => {
                results.push(isAvailable);
            });

            assert.deepEqual(results, []);
            registerTheme("later", LATER);
            assert.deepEqual(results, [true]);
        });

        it("should reject the promise when the notAvailableCb throws", () => {
            return requestTheme("later", () => {
                throw new Error("Load failed");
            }).then(() => {
                assert.fail("Should not resolve");
            }, (reason) => {
                assert.equal(_message(reason), "Load failed");
                assert.equal(getTheme(), ANSI_THEME);
            });
        });

        it("should reject the promise when the notAvailableCb returns a rejected promise", () => {
            return requestTheme("later", () => {
                return { then: (resolve: any, reject: any) => reject(new Error("Import failed")) } as PromiseLike<any>;
            }).then(() => {
                assert.fail("Should not resolve");
            }, (reason) => {
                assert.equal(_message(reason), "Import failed");
            });
        });

        it("should fail when the then of the notAvailableCb result throws, or the notAvailableCb throws any value", () => {
            let results: any[] = [];
            let pending = _registry().l.length;
            requestTheme("later", () => {
                return { then: () => {
                    throw new Error("Then failed");
                } } as any;
            }, (isAvailable, reason) => {
                results.push([isAvailable, _message(reason)]);
            });

            requestTheme("later", () => {
                throw 0;
            }, (isAvailable, reason) => {
                results.push([isAvailable, reason]);
            }, 0);

            assert.deepEqual(results, [[false, "Then failed"], [false, 0]]);
            assert.equal(_registry().l.length, pending);
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should treat a callback that is not a function as no callback", () => {
            registerTheme("mine", MINE);

            // Without a doneCb function a promise is returned
            let promise: any = requestTheme("mine", "load" as any, true as any);
            assert.isFunction(promise.then);
            assert.equal(getTheme(), MINE);
            setTheme();

            // The theme still waits to be registered
            let pending = _registry().l.length;
            let results: any[] = [];
            requestTheme("later", 42 as any, (isAvailable) => {
                results.push(isAvailable);
            });
            assert.equal(_registry().l.length, pending + 1);
            registerTheme("later", LATER);
            assert.deepEqual(results, [true]);
            return promise;
        });

        it("should say the longest delay that it waited for in the reason", () => {
            let delays: any[] = [];
            let timers: any[] = [];
            setTimeoutOverrides([(callback: any, ms?: number) => {
                delays.push(ms);
                timers.push(callback);
                return 0 as any;
            }, () => {
                // Not used
            }]);

            let results: any[] = [];
            try {
                requestTheme("later", null, (isAvailable, reason) => {
                    results.push([isAvailable, _message(reason)]);
                }, 1e12);
            } finally {
                setTimeoutOverrides();
            }

            assert.deepEqual(delays, [2147483647]);
            timers[0]();
            assert.deepEqual(results, [[false, "The \"later\" theme was not available within 2147483647ms"]]);
        });

        it("should fail when the theme is not registered before the timeout", (done) => {
            requestTheme("later", null, (isAvailable, reason) => {
                try {
                    assert.isFalse(isAvailable);
                    assert.isTrue(_message(reason).indexOf("10ms") !== -1, _message(reason));

                    // Registering the theme later doesn't change the theme
                    registerTheme("later", LATER);
                    assert.equal(getTheme(), ANSI_THEME);
                    done();
                } catch (e) {
                    done(e);
                }
            }, 10);
        });

        it("should fail when another theme is set before the requested theme is registered", () => {
            let results: any[] = [];
            requestTheme("later", null, (isAvailable, reason) => {
                results.push([isAvailable, _message(reason)]);
            });

            setTheme(MINE);
            registerTheme("later", LATER);
            assert.deepEqual(results, [[false, "Another theme was used before the \"later\" theme was used"]]);
            assert.equal(getTheme(), MINE);
        });

        it("should fail immediately when another theme is set, even without a timeout", () => {
            let results: any[] = [];
            let pending = _registry().l.length;
            requestTheme("later", null, (isAvailable, reason) => {
                results.push([isAvailable, _message(reason)]);
            }, 0);
            assert.equal(_registry().l.length, pending + 1);

            setTheme(MINE);
            assert.deepEqual(results, [[false, "Another theme was used before the \"later\" theme was used"]]);
            assert.equal(_registry().l.length, pending);
            assert.equal(getTheme(), MINE);
        });

        it("should fail when the current theme is set again", () => {
            let results: any[] = [];
            requestTheme("later", null, (isAvailable) => {
                results.push(isAvailable);
            });

            setTheme();
            registerTheme("later", LATER);
            assert.deepEqual(results, [false]);
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should only fail the requests of this copy of chromacon and of the request bundle", () => {
            let cancelled: string[] = [];
            let requests = [
                // A pending request of another copy of chromacon, and a pending request from the request bundle
                { k: "$other", a: () => true, n: () => { /* Waiting */ }, c: () => {
                    cancelled.push("other copy");
                } },
                { k: "$other", n: () => { /* Waiting */ }, c: () => {
                    cancelled.push("request bundle");
                } }
            ];
            arrForEach(requests, (request) => {
                _registry().l.push(request);
            });

            try {
                setTheme(MINE);
                assert.deepEqual(cancelled, ["request bundle"]);
            } finally {
                arrForEach(requests, (request) => {
                    _registry().l.splice(_registry().l.indexOf(request), 1);
                });
            }
        });

        it("should wait without a timeout for Infinity, or for the longest delay with a longer timeout", (done) => {
            let results: any[] = [];
            requestTheme("later", null, (isAvailable) => {
                results.push(isAvailable);
            }, Infinity);
            requestTheme("later", null, (isAvailable) => {
                results.push(isAvailable);
            }, Math.pow(2, 31) + 10);

            scheduleTimeout(() => {
                try {
                    // A longer delay than the longest timer delay would be used as 1ms
                    assert.deepEqual(results, []);
                    registerTheme("later", LATER);
                    assert.deepEqual(results, [true, true]);
                    done();
                } catch (e) {
                    done(e);
                }
            }, 20);
        });

        it("should not report an unhandled rejection for a failed request that is not awaited", function (done) {
            let process = (getGlobal() as any).process;
            if (!isNode() || !process) {
                this.skip();
                return;
            }

            let unhandled: any[] = [];
            let onUnhandled = (reason: any) => {
                unhandled.push(reason);
            };

            process.on("unhandledRejection", onUnhandled);
            requestTheme("later");
            setTheme(MINE);
            scheduleTimeout(() => {
                process.removeListener("unhandledRejection", onUnhandled);
                try {
                    assert.deepEqual(unhandled, []);
                    done();
                } catch (e) {
                    done(e);
                }
            }, 20);
        });

        it("should not report an unhandled rejection of ts-async's own promise for a failed request that is not awaited", function (done) {
            let process = (getGlobal() as any).process;
            if (!isNode() || !process) {
                this.skip();
                return;
            }

            let unhandled: any[] = [];
            let onUnhandled = (reason: any) => {
                unhandled.push(reason);
            };

            process.on("unhandledRejection", onUnhandled);
            setCreatePromiseImpl(createAsyncPromise);
            let promise: IPromise<void>;
            try {
                promise = requestTheme("later");
            } finally {
                // Restore the default implementation
                setCreatePromiseImpl(null);
            }

            setTheme(MINE);
            assert.equal(promise.state, "rejected");

            // ts-async reports an unhandled rejection after 10ms
            scheduleTimeout(() => {
                process.removeListener("unhandledRejection", onUnhandled);
                try {
                    assert.deepEqual(unhandled, []);
                    done();
                } catch (e) {
                    done(e);
                }
            }, 50);
        });

        it("should still reject the promise for the code that awaits it", () => {
            let promise = requestTheme("later");
            setTheme(MINE);
            return promise.then(() => {
                assert.fail("The request should fail");
            }, (reason) => {
                assert.equal(_message(reason), "Another theme was used before the \"later\" theme was used");
            });
        });

        it("should keep a node process running for a promise, but not for a doneCb", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            this.timeout(10000);
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let childProcess = require("child_process");
            let dist = JSON.stringify(path.resolve(__dirname, "../../../dist/es5/main/chromacon.js"));
            let execPath = (getGlobal() as any).process.execPath;
            let run = (script: string) => childProcess.spawnSync(execPath, ["-e", "const c = require(" + dist + ");" + script], { encoding: "utf8" });

            // The code that awaits the promise continues when the request fails
            let awaited = run("c.requestTheme('missing', null, null, 50).then(() => console.log('resolved'), () => console.log('rejected'));");
            assert.equal(awaited.stdout.trim(), "rejected", awaited.stderr);

            // A request with a doneCb doesn't keep the process running
            let callback = run("c.requestTheme('missing', null, () => console.log('called'), 5000); console.log('exit');");
            assert.equal(callback.stdout.trim(), "exit", callback.stderr);
        });

        it("should only use the latest requested theme", () => {
            let results: any[] = [];
            requestTheme("later", null, (isAvailable) => {
                results.push(["later", isAvailable]);
            });
            requestTheme("mine", null, (isAvailable) => {
                results.push(["mine", isAvailable]);
            });

            registerTheme("later", LATER);
            assert.equal(getTheme(), ANSI_THEME);
            registerTheme("mine", MINE);
            assert.equal(getTheme(), MINE);
            assert.deepEqual(results, [["later", false], ["mine", true]]);
        });

        it("should complete every request for the same theme", () => {
            let results: any[] = [];
            requestTheme("later", null, (isAvailable) => {
                results.push(isAvailable);
            });
            requestTheme("Later", null, (isAvailable) => {
                results.push(isAvailable);
            });

            registerTheme("later", LATER);
            assert.deepEqual(results, [true, true]);
            assert.equal(getTheme(), LATER);
        });

        it("should remove the pending request when it's done", () => {
            let listeners = _registry().l.length;
            requestTheme("later", null, () => {
                // Done
            });
            assert.equal(_registry().l.length, listeners + 1);

            registerTheme("later", LATER);
            assert.equal(_registry().l.length, listeners);
        });

        it("should fail for an invalid theme name", () => {
            let results: any[] = [];
            requestTheme(5 as any, null, (isAvailable, reason) => {
                results.push([isAvailable, _message(reason)]);
            });

            assert.deepEqual(results, [[false, "Invalid theme name"]]);
        });

        it("should not throw when the doneCb throws, and report the error as an uncaught error", () => {
            let timers: any[] = [];
            setTimeoutOverrides([(callback: any, ms?: number) => {
                timers.push(callback);
                return 0 as any;
            }, () => {
                // Not used
            }]);

            try {
                registerTheme("mine", MINE);
                requestTheme("mine", null, () => {
                    throw new Error("Done failed");
                });

                assert.equal(getTheme(), MINE);
            } finally {
                setTimeoutOverrides();
            }

            // The error is thrown by a timer, without stopping the request
            assert.equal(timers.length, 1);
            assert.throws(() => timers[0](), "Done failed");
        });

        it("should throw the error of the doneCb to the caller without timers", () => {
            setTimeoutOverrides([() => {
                throw new Error("No timers");
            }, () => {
                // Not used
            }]);

            try {
                registerTheme("mine", MINE);
                assert.throws(() => {
                    requestTheme("mine", null, () => {
                        throw new Error("Done failed");
                    });
                }, "Done failed");

                // The request still completed
                assert.equal(getTheme(), MINE);
            } finally {
                setTimeoutOverrides();
            }
        });

        it("should call the callbacks of the promise synchronously when a timeout can't be scheduled", () => {
            setTimeoutOverrides([() => {
                throw new Error("No timers");
            }, () => {
                // Not used
            }]);

            let results: any[] = [];
            let failed = (reason: any) => {
                results.push(reason.message);
            };

            try {
                // Available, registered later, replaced by another theme and an invalid name
                requestTheme("ansi").then(() => {
                    results.push("available");
                });
                requestTheme("mine").then(() => {
                    results.push("registered");
                });
                registerTheme("mine", MINE);
                requestTheme("later").then(null, failed);
                setTheme("ansi");
                requestTheme(5 as any).then(null, failed);
                results.push("returned");
            } finally {
                setTimeoutOverrides();
            }

            assert.deepEqual(results, [
                "available",
                "registered",
                "Another theme was used before the \"later\" theme was used",
                "Invalid theme name",
                "returned"
            ]);
        });

        it("should report any value that the doneCb throws as an uncaught error", () => {
            let timers: any[] = [];
            setTimeoutOverrides([(callback: any, ms?: number) => {
                timers.push(callback);
                return 0 as any;
            }, () => {
                // Not used
            }]);

            try {
                registerTheme("mine", MINE);
                requestTheme("mine", null, () => {
                    throw undefined;
                });
            } finally {
                setTimeoutOverrides();
            }

            assert.equal(timers.length, 1);
            let thrown: any = "none";
            try {
                timers[0]();
            } catch (e) {
                thrown = e;
            }

            assert.strictEqual(thrown, undefined);
        });

        it("should complete the request for a theme registered by another copy of chromacon", () => {
            let results: any[] = [];
            requestTheme("later", null, (isAvailable) => {
                results.push(isAvailable);
            });

            // A self-contained theme bundle registers its theme and calls the pending requests
            _registry().t["$later"] = LATER;
            _registry().l.slice().forEach((request) => request.n("$later"));
            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), LATER);
        });
    });

    describe("before chromacon is first used", () => {
        let others: ITestRegistry["a"];

        beforeEach(() => {
            // Without this copy's activator, which the first use adds again, and the activators of the other copies of
            // chromacon (e.g. the other test bundles of the worker tests)
            _resetActiveTheme();
            others = _registry().a.splice(0, _registry().a.length);
        });

        afterEach(function () {
            // The requests that the test left pending, before chromacon is used again (which may complete them)
            let left = _pendingCount();
            _registry().g = null;
            arrForEach(others, (activator) => {
                _registry().a.push(activator);
            });

            // Use chromacon again, which adds its activator
            getColorLevel();
            _checkPending(this, left, pending);
        });

        it("should keep the theme set by the callback of a request that is completed", () => {
            let results: boolean[] = [];
            requestTheme("mine", null, (isAvailable) => {
                results.push(isAvailable);
                setTheme(LATER);
            });

            registerTheme("mine", MINE);
            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), LATER);
            assert.equal(red("x"), "[later:x]");
        });

        it("should keep the color level set by the callback of a request that is completed", () => {
            requestTheme("mine", null, () => {
                setColorLevel(ColorLevel.None);
            });

            registerTheme("mine", MINE);
            assert.equal(getTheme(), MINE);
            assert.equal(getColorLevel(), ColorLevel.None);
            assert.equal(red("x"), "x");
        });

        it("should keep the color level set by the callback of a request bundle request that the first use completes", () => {
            registerTheme("mine", MINE);
            let levels: ColorLevel[] = [];
            requestThemeStub("mine", null, () => {
                setColorLevel(ColorLevel.None);
                levels.push(getColorLevel());
            });

            // No copy of chromacon is used yet, so the first use completes the request
            assert.deepEqual(levels, []);
            assert.equal(red("x"), "x");
            assert.deepEqual(levels, [ColorLevel.None]);
            assert.equal(getTheme(), MINE);
            assert.equal(getColorLevel(), ColorLevel.None);
        });

        it("should keep the color level that is set rather than the level set by the callback of the request that it completes", () => {
            registerTheme("mine", MINE);
            let called = 0;
            requestThemeStub("mine", null, () => {
                called++;
                setColorLevel(ColorLevel.Basic);
            });

            // The first use of chromacon, which completes the request
            setColorLevel(ColorLevel.None);
            assert.equal(called, 1);
            assert.equal(getTheme(), MINE);
            assert.equal(getColorLevel(), ColorLevel.None);

            // The level is also kept when the theme changes
            setTheme(LATER);
            assert.equal(getColorLevel(), ColorLevel.None);
        });

        it("should keep the detector that is set rather than the detector set by the callback of the request that it completes", () => {
            registerTheme("mine", MINE);
            let called = 0;
            requestThemeStub("mine", null, () => {
                called++;
                setColorDetector(() => ColorLevel.Basic);
            });

            // The first use of chromacon, which completes the request
            setColorDetector(() => ColorLevel.None);
            assert.equal(called, 1);
            assert.equal(getTheme(), MINE);
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.None);

            // The detector is also kept when the theme changes
            setTheme(LATER);
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.None);
        });

        it("should detect the color level (AutoDetect) rather than keep the level set by the callback of the request that it completes", () => {
            registerTheme("mine", MINE);
            requestThemeStub("mine", null, () => {
                setColorLevel(ColorLevel.None);
                setColorDetector(() => ColorLevel.Basic);
            });

            // The first use of chromacon, which completes the request
            setColorLevel(ColorLevel.AutoDetect);
            assert.equal(getColorLevel(), ColorLevel.Basic);
            setTheme(LATER);
            assert.equal(getColorLevel(), ColorLevel.Basic);
        });

        it("should use a theme that is set rather than the theme of a completed request bundle request", () => {
            registerTheme("mine", MINE);

            // A request from the request bundle was completed by another copy of chromacon
            _registry().g = "$mine";
            assert.isTrue(setTheme("ansi"));
            assert.equal(getTheme(), ANSI_THEME);
            red("x");
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should use the default theme that is set rather than the theme of a completed request bundle request", () => {
            registerTheme("mine", MINE);
            _registry().g = "$mine";
            setTheme();
            red("x");
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should use the requested default theme rather than the theme of a completed request bundle request", () => {
            registerTheme("mine", MINE);
            _registry().g = "$mine";
            let results: boolean[] = [];
            requestTheme("ansi", null, (isAvailable) => {
                results.push(isAvailable);
            });

            assert.deepEqual(results, [true]);
            red("x");
            assert.equal(getTheme(), ANSI_THEME);
        });

        it("should return the theme of a completed request bundle request from getTheme", () => {
            registerTheme("mine", MINE);
            _registry().g = "$mine";
            assert.equal(getTheme(), MINE);
            assert.equal(red("x"), "[mine:x]");
        });

        it("should remove its activator when it's reset, and add it once when it's first used", () => {
            _registry().a.push({ deref: () => _activateTheme });
            _resetActiveTheme();
            assert.deepEqual(_registry().a, []);

            getColorLevel();
            red("x");
            assert.deepEqual(_activators(), [_activateTheme]);
        });

        it("should keep a weak reference to the activator, and remove the references to the copies that were garbage collected", () => {
            let used: any[] = [];
            let activator = (key: string | null) => {
                used.push(key);
                return true;
            };

            // A copy of chromacon that was garbage collected, whose reference is removed when another copy is added
            _registry().a.push({ deref: (): any => undefined });
            _addThemeActivator(activator);
            assert.deepEqual(_activators(), [activator]);
            if (getInst("WeakRef")) {
                assert.equal(objToString(_registry().a[0]), "[object WeakRef]");
            }

            // Or when the request bundle uses a theme with the loaded copies
            _registry().a.push({ deref: (): any => undefined });
            registerTheme("mine", MINE);
            let results: any[] = [];
            requestThemeStub("mine", null, (isAvailable) => {
                results.push(isAvailable);
            });
            assert.deepEqual(results, [true]);
            assert.deepEqual(used, ["$mine"]);
            assert.deepEqual(_activators(), [activator]);
            _removeActivator(activator);
        });

        it("should keep the activator without WeakRef (e.g. an ES5 runtime)", () => {
            let global = getGlobal() as any;
            let orgWeakRef = global.WeakRef;
            let activator = () => true;
            try {
                global.WeakRef = undefined;
                _addThemeActivator(activator);
            } finally {
                global.WeakRef = orgWeakRef;
            }

            assert.deepEqual(_activators(), [activator]);
            assert.notEqual(objToString(_registry().a[0]), "[object WeakRef]");
            _removeActivator(activator);
        });

        it("should add its activator while the chromacon bundle is loaded without timers", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            registerTheme("mine", MINE);
            let results: boolean[] = [];
            requestThemeStub("mine", null, (isAvailable) => {
                results.push(isAvailable);
            });

            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            let bundlePath = require.resolve(path.resolve(__dirname, "../../../src/bundle"));
            delete require.cache[bundlePath];
            setTimeoutOverrides([() => {
                throw new Error("No timers");
            }, () => {
                // Not used
            }]);

            try {
                // eslint-disable-next-line @typescript-eslint/no-var-requires, security/detect-non-literal-require -- the bundle's entry
                require(path.resolve(bundlePath));

                // Completed while the bundle is loaded, as it can't wait for it to finish loading
                assert.deepEqual(results, [true]);
                assert.deepEqual(_activators(), [_activateTheme]);
            } finally {
                setTimeoutOverrides();
            }

            assert.equal(getTheme(), MINE);
        });
    });

    describe("requestTheme timeouts", () => {
        let delays: any[];

        beforeEach(() => {
            delays = [];
            // Each test cancels its requests, so their timers are only recorded and never started
            setTimeoutOverrides([(callback: any, ms?: number) => {
                delays.push(ms);
                return delays.length;
            }, () => {
                // Nothing to cancel
            }]);
        });

        afterEach(() => {
            setTimeoutOverrides();
        });

        it("should use the default timeout for a timeout that is NaN or not a number", () => {
            requestTheme("missing-nan", null, () => {
                // Not available
            }, NaN);
            requestTheme("missing-string", null, () => {
                // Not available
            }, "100" as any);

            // Cancels the pending requests
            setTheme();
            assert.deepEqual(delays, [30000, 30000]);
        });

        it("should not use a timer for a timeout of 0, a negative timeout or Infinity", () => {
            arrForEach([0, -1, Infinity, -Infinity], (timeout) => {
                requestTheme("missing", null, () => {
                    // Not available
                }, timeout);
            });

            setTheme();
            assert.deepEqual(delays, []);
        });
    });

    describe("requestTheme (request bundle)", () => {
        beforeEach(() => {
            // Use chromacon, which adds its activator
            getColorLevel();
        });

        afterEach(function () {
            // The requests that the test left pending, before the request of the request bundle cancels them
            let left = _pendingCount();

            // Restore the default theme of every copy of chromacon (e.g. the other test bundles of the worker tests)
            requestThemeStub("ansi", null, () => {
                // Done
            });
            _checkPending(this, left, pending);
        });

        it("should add the activator when chromacon is used", () => {
            assert.isTrue(_registry().a.length >= 1);
        });

        it("should use the theme with the loaded chromacon", () => {
            registerTheme("mine", MINE);
            let results: any[] = [];
            let result = requestThemeStub("mine", null, (isAvailable, reason) => {
                results.push([isAvailable, reason]);
            });

            assert.equal(result, undefined);
            assert.deepEqual(results, [[true, undefined]]);
            assert.equal(getTheme(), MINE);
        });

        it("should wait for chromacon to be loaded", () => {
            let notAvailable: string[] = [];
            let results: any[] = [];
            _beforeLoad(() => {
                registerTheme("mine", MINE);
                requestThemeStub("mine", (name) => {
                    notAvailable.push(name);
                }, (isAvailable) => {
                    results.push(isAvailable);
                });

                // The theme is registered, so it's only waiting for chromacon
                assert.deepEqual(notAvailable, []);
                assert.deepEqual(results, []);
                assert.equal(getTheme(), ANSI_THEME);
            });

            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), MINE);
        });

        it("should wait for the theme and chromacon", () => {
            let notAvailable: string[] = [];
            let results: any[] = [];
            _beforeLoad(() => {
                requestThemeStub("later", (name) => {
                    notAvailable.push(name);
                }, (isAvailable) => {
                    results.push(isAvailable);
                });
                assert.deepEqual(notAvailable, ["later"]);

                // Still waiting for chromacon
                registerTheme("later", LATER);
                assert.deepEqual(results, []);
            });

            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), LATER);
        });

        it("should resolve the promise when chromacon is loaded", () => {
            let promise: IPromise<void> | undefined;
            _beforeLoad(() => {
                registerTheme("mine", MINE);
                promise = requestThemeStub("mine");
            });

            return (promise as IPromise<void>).then(() => {
                assert.equal(getTheme(), MINE);
            });
        });

        it("should fail when chromacon is not loaded before the timeout", (done) => {
            let activators = _registry().a.splice(0, _registry().a.length);
            registerTheme("mine", MINE);
            requestThemeStub("mine", null, (isAvailable, reason) => {
                arrForEach(activators, (activator) => {
                    _registry().a.push(activator);
                });

                try {
                    assert.isFalse(isAvailable);
                    assert.isTrue(_message(reason).indexOf("10ms") !== -1, _message(reason));
                    assert.equal(getTheme(), ANSI_THEME);
                    done();
                } catch (e) {
                    done(e);
                }
            }, 10);
        });

        it("should fail when another theme is set before the requested theme is registered", () => {
            let results: any[] = [];
            requestThemeStub("mine", null, (isAvailable, reason) => {
                results.push([isAvailable, _message(reason)]);
            });

            setTheme(LATER);
            registerTheme("mine", MINE);
            assert.deepEqual(results, [[false, "Another theme was used before the \"mine\" theme was used"]]);
            assert.equal(getTheme(), LATER);
        });

        it("should use the theme with the copies of chromacon that are loaded after the request is done", () => {
            registerTheme("mine", MINE);
            let results: any[] = [];
            requestThemeStub("mine", null, (isAvailable) => {
                results.push(isAvailable);
            });
            assert.deepEqual(results, [true]);
            assert.equal(_registry().g, "$mine");

            // Another copy of chromacon is loaded (or first used) later
            let used: any[] = [];
            let activator = (key: string | null) => {
                used.push(key);
                return true;
            };

            _addThemeActivator(activator);
            _removeActivator(activator);
            assert.deepEqual(used, ["$mine"]);

            // A new request from the request bundle replaces it
            requestThemeStub("later", null, () => {
                // Done
            });
            assert.equal(_registry().g, null);
            setTheme();
        });

        it("should only use the latest request from chromacon or the request bundle", () => {
            let results: any[] = [];
            _beforeLoad(() => {
                requestThemeStub("later", null, (isAvailable) => {
                    results.push(["later", isAvailable]);
                });
            });

            requestTheme("mine", null, (isAvailable) => {
                results.push(["mine", isAvailable]);
            });

            registerTheme("later", LATER);
            registerTheme("mine", MINE);
            assert.deepEqual(results, [["later", false], ["mine", true]]);
            assert.equal(getTheme(), MINE);
        });

        // Load a new copy of the chromacon bundle (which adds its own activator), while only the activators that
        // the test adds are used, the results are checked once the bundle's timers have run
        function _loadBundle(test: (bundle: () => any, results: any[]) => void, check: (bundle: any, results: any[]) => void): IPromise<void> {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            let bundlePath = path.resolve(__dirname, "../../../bundle/es5/umd/chromacon.js");
            let results: any[] = [];
            let bundle: any;
            let activators = _registry().a.splice(0, _registry().a.length);
            let restore = () => {
                arrForEach(activators, (activator) => {
                    _registry().a.push(activator);
                });
            };

            try {
                delete require.cache[bundlePath];
                registerTheme("mine", MINE);
                requestThemeStub("mine", null, (isAvailable) => {
                    // The bundle's exports are available to the callback
                    results.push([isAvailable, bundle && typeof bundle.red]);
                });

                test(() => {
                    // eslint-disable-next-line @typescript-eslint/no-var-requires, security/detect-non-literal-require -- the built bundle
                    return bundle = require(path.resolve(bundlePath));
                }, results);
            } catch (e) {
                restore();
                throw e;
            }

            return createTimeoutPromise<void>(10, true).then(() => {
                restore();
                check(bundle, results);
                bundle.setTheme();
            }, (e) => {
                restore();
                throw e;
            });
        }

        it("should complete the request once the chromacon bundle is loaded", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            return _loadBundle((load, results) => {
                load();

                // After the bundle has finished loading, so that the callback can use it
                assert.deepEqual(results, []);
            }, (bundle, results) => {
                assert.deepEqual(results, [[true, "function"]]);
                assert.equal(bundle.getTheme(), MINE);
            });
        });

        it("should complete the request when the chromacon bundle is first used before then", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            return _loadBundle((load, results) => {
                let bundle = load();
                assert.equal(bundle.getTheme(), MINE);
                assert.deepEqual(results, [[true, "function"]]);
            }, (bundle, results) => {
                // Only completed once
                assert.deepEqual(results, [[true, "function"]]);
                assert.equal(bundle.getTheme(), MINE);
            });
        });

        it("should complete the request when the chromacon bundle is loaded without timers", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            // A runtime without timers (its own global object, and so its own theme registry)
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let fs = require("fs");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let vm = require("vm");
            let context = vm.createContext({});
            let load = (name: string) => {
                // eslint-disable-next-line security/detect-non-literal-fs-filename -- the built bundles
                vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../../../bundle/es5/umd/" + name)).toString(), context);
            };

            load("chromacon-request.js");
            vm.runInContext("var results = []; nevware21['chromacon-request'].requestTheme('ansi', null, function (isAvailable) { results.push(isAvailable); }, 0);", context);
            assert.deepEqual(vm.runInContext("results", context), []);

            // Completed while the bundle is loaded, as it can't wait for it to finish loading
            load("chromacon.js");
            assert.deepEqual(vm.runInContext("results", context), [true]);
            assert.equal(vm.runInContext("typeof nevware21.chromacon.red", context), "function");
        });

        it("should settle the promise of a request in an ES5 runtime without timers", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let fs = require("fs");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let vm = require("vm");

            arrForEach([".js", ".min.js"], (ext) => {
                // A new global object has no timers, and without these it's an ES5 runtime
                let context = vm.createContext({});
                vm.runInContext("delete this.Promise; delete this.Symbol; var results = [];", context);

                let load = (name: string) => {
                    // eslint-disable-next-line security/detect-non-literal-fs-filename -- the built bundles
                    vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../../../bundle/es5/umd/" + name + ext)).toString(), context);
                };
                let run = (code: string) => {
                    return JSON.parse(vm.runInContext(code + "\nJSON.stringify(results);", context));
                };

                load("chromacon-request");
                assert.deepEqual(run("nevware21['chromacon-request'].requestTheme('ansi').then(function () { results.push('loaded'); });"), [], ext);

                load("chromacon");
                assert.deepEqual(run(""), ["loaded"], ext);

                // Available, replaced by another theme and an invalid name
                assert.deepEqual(run([
                    "var c = nevware21.chromacon, failed = function (reason) { results.push(reason.message); };",
                    "results = [];",
                    "c.requestTheme('ansi').then(function () { results.push('available'); });",
                    "c.requestTheme('later').then(null, failed);",
                    "c.setTheme('ansi');",
                    "c.requestTheme(5).then(null, failed);"
                ].join("\n")), [
                    "available",
                    "Another theme was used before the \"later\" theme was used",
                    "Invalid theme name"
                ], ext);
            });
        });

        it("should use its own registry when the registry's name has another value, and leave the value unchanged", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let fs = require("fs");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let vm = require("vm");
            // eslint-disable-next-line security/detect-non-literal-fs-filename -- the built bundle
            let bundle = fs.readFileSync(path.resolve(__dirname, "../../../bundle/es5/umd/chromacon.js")).toString();
            let red = "\x1b[31mx\x1b[39m";

            // Values that are not a registry, e.g. a partial registry (without the activators)
            arrForEach([
                "1",
                "\"registry\"",
                "{}",
                "[]",
                "{ t: {}, l: [] }",
                "{ t: {}, l: [], g: null }",
                "{ t: 1, l: [], a: [] }"
            ], (value) => {
                // A runtime with its own global object, and so its own registry
                let context = vm.createContext({});
                vm.runInContext("var " + REGISTRY_NAME + " = " + value + ";", context);
                vm.runInContext(bundle, context);

                let results = vm.runInContext([
                    "var c = nevware21.chromacon, results = [];",
                    "c.setColorLevel(1);",
                    "results.push(c.red('x'));",
                    "c.registerTheme('mine', { colorLevel: 1, getFormatter: function () {",
                    "    return {",
                    "        format: function (v) { return '[' + v + ']'; },",
                    "        toString: function () { return ''; }",
                    "    };",
                    "} });",
                    "results.push(c.setTheme('mine'), c.red('x'));",
                    "c.requestTheme('ansi', null, function (isAvailable) { results.push(isAvailable); }, 0);",
                    "results.push(c.red('x'));",
                    "JSON.stringify(results);"
                ].join("\n"), context);

                assert.equal(results, JSON.stringify([red, true, "[x]", true, red]), value);
                let expected = vm.runInNewContext("JSON.stringify(" + value + ")");
                assert.equal(vm.runInContext("JSON.stringify(" + REGISTRY_NAME + ")", context), expected, value);
            });
        });

        it("should wait without a timeout without timers, and throw an error of the doneCb to the caller", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            // A runtime without timers (its own global object, and so its own theme registry)
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let fs = require("fs");
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let vm = require("vm");
            let context = vm.createContext({});
            // eslint-disable-next-line security/detect-non-literal-fs-filename -- the built bundle
            vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../../../bundle/es5/umd/chromacon.js")).toString(), context);

            // With the default timeout, the request waits (without throwing) until the theme is registered
            vm.runInContext("var c = nevware21.chromacon, results = [], notAvailable = 0;" +
                "c.requestTheme('mine', function () { notAvailable++; }, function (isAvailable) { results.push(isAvailable); });", context);
            assert.deepEqual(vm.runInContext("[results, notAvailable]", context), [[], 1]);
            vm.runInContext("c.registerTheme('mine', { getFormatter: c.ANSI_THEME.getFormatter });", context);
            assert.deepEqual(vm.runInContext("results", context), [true]);

            // The error of a doneCb that requestTheme calls is thrown to its caller, as it can't be reported later
            assert.throws(() => {
                vm.runInContext("c.requestTheme('mine', null, function () { throw new Error('boom'); });", context);
            }, /boom/);

            // The error of a doneCb that is called when a promise of the notAvailableCb is rejected is ignored
            vm.runInContext("var thenable = { then: function (a, reject) { reject(new Error('load')); } };" +
                "c.requestTheme('other', function () { return thenable; }, function () { throw new Error('ignored'); });", context);
        });

        it("should only include requestTheme in the request bundle", function () {
            if (!isNode()) {
                this.skip();
                return;
            }

            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let path = require("path");
            // eslint-disable-next-line @typescript-eslint/no-var-requires, security/detect-non-literal-require -- the built bundle
            let bundle = require(path.resolve(__dirname, "../../../bundle/es5/umd/chromacon-request.js"));
            assert.deepEqual(Object.keys(bundle), ["requestTheme"]);

            registerTheme("mine", MINE);
            let results: any[] = [];
            bundle.requestTheme("mine", null, (isAvailable: boolean) => {
                results.push(isAvailable);
            });

            assert.deepEqual(results, [true]);
            assert.equal(getTheme(), MINE);
        });
    });
});

describe("Theme fixes", () => {
    const MINE = createTheme("mine");
    const NO_LEVEL: ITheme = {
        getFormatter: () => ({
            format: (value: string) => "[" + value + "]",
            toString: () => "["
        })
    };

    let pending: number;

    beforeEach(() => {
        pending = _pendingCount();
    });

    afterEach(function () {
        // The requests that the test left pending, before setTheme() cancels them
        let left = _pendingCount();
        setColorDetector();
        setColorLevel();
        setTheme();
        registerTheme("mine", null);
        _checkPending(this, left, pending);
    });

    it("should keep a color level set with setColorLevel when the theme changes, up to the theme's level", () => {
        setColorLevel(ColorLevel.None);
        assert.isTrue(setTheme(MINE));
        assert.equal(getColorLevel(), ColorLevel.None);
        assert.equal(red("x"), "x");

        setTheme();
        assert.equal(getColorLevel(), ColorLevel.None);

        // The theme's own (maximum) level still applies
        setColorLevel(ColorLevel.Rgb);
        setTheme(MINE);
        assert.equal(getColorLevel(), ColorLevel.Basic);
        setTheme();
        assert.equal(getColorLevel(), ColorLevel.Rgb);

        // Until it's reset
        setColorLevel();
        setTheme(MINE);
        assert.equal(getColorLevel(), ColorLevel.Basic);
        assert.equal(red("x"), "[mine:x]");
    });

    it("should keep a color detector set with setColorDetector when the theme changes", () => {
        setColorDetector(() => ColorLevel.Ansi256);
        setColorLevel();
        assert.equal(getColorLevel(), ColorLevel.Ansi256);

        setTheme(NO_LEVEL);
        assert.equal(getColorLevel(), ColorLevel.Ansi256);

        setColorDetector(() => ColorLevel.None);
        setColorLevel();
        setTheme();
        assert.equal(getColorLevel(), ColorLevel.None);
    });

    it("should format the text with the theme's formatText at ColorLevel.None", () => {
        let escaped: ITheme = {
            colorLevel: ColorLevel.Basic,
            getFormatter: () => ({
                format: (value: string) => "<b>" + value + "</b>",
                toString: () => "<b>"
            }),
            formatText: (value: string) => value.replace(/</g, "&lt;")
        };

        assert.isTrue(setTheme(escaped));
        assert.equal(red("<x>"), "<b><x></b>");
        setColorLevel(ColorLevel.None);
        assert.equal(red("<x>"), "&lt;x>");
        assert.equal(String(red), "");
    });

    it("should not use a theme with a function that is not a function", () => {
        assert.isFalse(setTheme({ getFormatter: 42 } as any));
        assert.isFalse(setTheme({ detector: "x" } as any));
        assert.equal(getTheme(), ANSI_THEME);
        setColorLevel(ColorLevel.Basic);
        assert.equal(red("x"), "\x1b[31mx\x1b[39m");
    });

    it("should accept an optional doneCb, and return a promise without one", () => {
        function useTheme(name: string, doneCb?: ThemeDoneFn) {
            return requestTheme(name, null, doneCb);
        }

        let results: any[] = [];
        registerTheme("mine", MINE);
        useTheme("mine", (isAvailable) => {
            results.push(isAvailable);
        });
        assert.deepEqual(results, [true]);

        setTheme();
        return requestTheme("mine").then(() => {
            assert.equal(getTheme(), MINE);
        });
    });

    it("should say that the theme was not used when it's registered but chromacon is not loaded", () => {
        let timers: any[] = [];
        let results: any[] = [];
        setTimeoutOverrides([(callback: any, ms?: number) => {
            timers.push(callback);
            return 0 as any;
        }, () => {
            // Not used
        }]);

        try {
            _beforeLoad(() => {
                registerTheme("mine", MINE);
                requestThemeStub("mine", null, (isAvailable, reason) => {
                    results.push([isAvailable, _message(reason)]);
                }, 50);

                assert.equal(timers.length, 1);
                timers[0]();
            });
        } finally {
            setTimeoutOverrides();
        }

        assert.deepEqual(results, [[false, "The \"mine\" theme was not used by chromacon (which was not loaded, or used) within 50ms"]]);
    });

    it("should say that the built-in ansi theme was not used when chromacon is not loaded", () => {
        let timers: any[] = [];
        let results: any[] = [];
        setTimeoutOverrides([(callback: any, ms?: number) => {
            timers.push(callback);
            return 0 as any;
        }, () => {
            // Not used
        }]);

        try {
            _beforeLoad(() => {
                requestThemeStub("ANSI", null, (isAvailable, reason) => {
                    results.push([isAvailable, _message(reason)]);
                }, 50);

                assert.equal(timers.length, 1);
                timers[0]();
            });
        } finally {
            setTimeoutOverrides();
        }

        assert.deepEqual(results, [[false, "The \"ANSI\" theme was not used by chromacon (which was not loaded, or used) within 50ms"]]);
    });
});

describe("Cancelled theme requests", () => {
    const FOO = createTheme("foo");
    let pendingBefore: number;

    beforeEach(() => {
        pendingBefore = _pendingCount();
    });

    afterEach(function () {
        // The requests that the test left pending, before setTheme() cancels them
        let left = _pendingCount();
        setTheme();
        registerTheme("foo", null);
        _checkPending(this, left, pendingBefore);
    });

    it("should not use the theme of a request that was cancelled while the theme was registered", () => {
        let results: any[] = [];
        requestTheme("foo", null, (isAvailable) => {
            results.push(["first", isAvailable]);

            // Sets another theme, which cancels the other request for the theme
            setTheme("ansi");
        });

        requestTheme("foo", null, (isAvailable, reason) => {
            results.push(["second", isAvailable, _message(reason)]);
        });

        registerTheme("foo", FOO);
        assert.deepEqual(results, [["first", true], ["second", false, "Another theme was used before the \"foo\" theme was used"]]);
        assert.equal(getTheme(), ANSI_THEME);
    });

    describe("with a callback that uses another theme", () => {
        const BAR = createTheme("bar");
        const BAZ = createTheme("baz");
        let results: any[];
        let pending: number;

        function done(name: string): ThemeDoneFn {
            return (isAvailable) => {
                results.push([name, isAvailable]);
            };
        }

        // A pending request for the foo theme, which calls the callback when it's cancelled
        function requestFoo(cb: () => void) {
            requestTheme("foo", null, (isAvailable) => {
                done("foo")(isAvailable);
                cb();
            });
        }

        beforeEach(() => {
            results = [];
            pending = _pendingCount();
        });

        afterEach(function () {
            // The requests that the test left pending, before setTheme() cancels them
            let left = _pendingCount();
            setTheme();
            registerTheme("bar", null);
            registerTheme("baz", null);
            _checkPending(this, left, pending);
        });

        it("should wait for the theme requested by the callback, rather than the request that cancelled it", () => {
            requestFoo(() => {
                requestTheme("baz", null, done("baz"));
            });

            requestTheme("bar", null, done("bar"));
            assert.deepEqual(results, [["foo", false], ["bar", false]]);
            assert.equal(_registry().l.length, pending + 1);

            registerTheme("bar", BAR);
            assert.equal(getTheme(), ANSI_THEME);
            registerTheme("baz", BAZ);
            assert.equal(getTheme(), BAZ);
            assert.deepEqual(results, [["foo", false], ["bar", false], ["baz", true]]);
        });

        it("should reject the promise of the request that is replaced by the callback", () => {
            requestFoo(() => {
                requestTheme("baz", null, done("baz"));
            });

            return requestTheme("bar").then(() => {
                assert.fail("The request was replaced");
            }, (reason) => {
                assert.equal(_message(reason), "Another theme was used before the \"bar\" theme was used");
                assert.deepEqual(results, [["foo", false]]);

                // The request of the callback is still pending
                assert.equal(_registry().l.length, pending + 1);
                registerTheme("baz", BAZ);
                assert.equal(getTheme(), BAZ);
                assert.deepEqual(results, [["foo", false], ["baz", true]]);
            });
        });

        it("should not call the notAvailableCb of the request that is replaced by the callback", () => {
            let loaded: string[] = [];
            requestFoo(() => {
                requestTheme("baz", (name) => {
                    loaded.push(name);
                }, done("baz"));
            });

            requestTheme("bar", (name) => {
                loaded.push(name);
            }, done("bar"));
            assert.deepEqual(loaded, ["baz"]);

            // The request of the callback is still pending
            assert.equal(_registry().l.length, pending + 1);
            registerTheme("baz", BAZ);
            assert.equal(getTheme(), BAZ);
            assert.deepEqual(results, [["foo", false], ["bar", false], ["baz", true]]);
        });

        it("should keep the available theme requested by the callback", () => {
            registerTheme("baz", BAZ);
            requestFoo(() => {
                requestTheme("baz", null, done("baz"));
            });

            requestTheme("bar", null, done("bar"));
            assert.equal(getTheme(), BAZ);
            registerTheme("bar", BAR);
            assert.equal(getTheme(), BAZ);
            assert.deepEqual(results, [["foo", false], ["bar", false], ["baz", true]]);
        });

        it("should keep the theme set by the callback", () => {
            registerTheme("bar", BAR);
            requestFoo(() => {
                assert.isTrue(setTheme(BAZ));
            });

            // Even when the requested theme is available
            requestTheme("bar", null, done("bar"));
            assert.equal(getTheme(), BAZ);
            assert.deepEqual(results, [["foo", false], ["bar", false]]);
        });

        it("should complete the request when the callback requests the same theme", () => {
            requestFoo(() => {
                requestTheme("bar", null, done("second"));
            });

            requestTheme("bar", null, done("first"));
            assert.deepEqual(results, [["foo", false]]);
            registerTheme("bar", BAR);
            assert.equal(getTheme(), BAR);
            assert.deepEqual(results, [["foo", false], ["second", true], ["first", true]]);
        });

        it("should complete the request when the callback registers the theme", () => {
            let loaded: string[] = [];
            requestFoo(() => {
                registerTheme("bar", BAR);
            });

            requestTheme("bar", (name) => {
                loaded.push(name);
            }, done("bar"));
            assert.equal(getTheme(), BAR);
            assert.deepEqual(results, [["foo", false], ["bar", true]]);
            assert.deepEqual(loaded, []);
        });

        it("should keep the theme set by the callback rather than the theme that is set", () => {
            let themes: ITheme[] = [];
            requestFoo(() => {
                themes.push(getTheme());
                assert.isTrue(setTheme(BAZ));
            });

            // The theme was set, and then replaced by the callback
            assert.isTrue(setTheme(BAR));
            assert.deepEqual(themes, [BAR]);
            assert.equal(getTheme(), BAZ);
            assert.equal(red("x"), "[baz:x]");
        });

        it("should keep the theme requested by the callback rather than the theme that is set", () => {
            registerTheme("baz", BAZ);
            requestFoo(() => {
                requestTheme("baz", null, done("baz"));
            });

            setTheme(BAR);
            assert.equal(getTheme(), BAZ);
            assert.deepEqual(results, [["foo", false], ["baz", true]]);
        });

        it("should wait for the theme requested by the callback rather than use the theme that is set", () => {
            requestFoo(() => {
                requestTheme("baz", null, done("baz"));
            });

            // Uses the default theme until the requested theme is available
            setTheme(BAR);
            assert.equal(getTheme(), ANSI_THEME);
            registerTheme("baz", BAZ);
            assert.equal(getTheme(), BAZ);
        });

        it("should keep the theme requested by the callback of a request bundle request", () => {
            registerTheme("baz", BAZ);
            requestThemeStub("foo", null, (isAvailable) => {
                done("foo")(isAvailable);
                requestThemeStub("baz", null, done("baz"));
            });

            try {
                requestThemeStub("bar", null, done("bar"));
                assert.deepEqual(results, [["foo", false], ["bar", false], ["baz", true]]);
                assert.equal(getTheme(), BAZ);

                // Also used by the copies of chromacon that are loaded later
                assert.equal(_registry().g, "$baz");
                registerTheme("bar", BAR);
                assert.equal(getTheme(), BAZ);
            } finally {
                // Restore the default theme of every copy of chromacon (e.g. the other test bundles of the worker tests)
                requestThemeStub("ansi", null, () => {
                    // Done
                });
            }
        });
    });
});

describe("Requested themes that throw when they're used", () => {
    const MINE = createTheme("mine");
    let results: any[];
    let pending: number;

    function createBroken(): ITheme {
        let broken = createTheme("broken");
        Object.defineProperty(broken, "colorLevel", {
            get: () => {
                throw new Error("Broken theme");
            }
        });

        return broken;
    }

    function done(isAvailable: boolean, reason?: any) {
        results.push([isAvailable, _message(reason)]);
    }

    function assertRejected(promise: IPromise<void>, message: string) {
        return promise.then(() => {
            assert.fail("The request should fail");
        }, (reason) => {
            assert.equal(_message(reason), message);
        });
    }

    beforeEach(() => {
        results = [];
        pending = _pendingCount();
    });

    afterEach(function () {
        // The requests that the test left pending, before setTheme() cancels them
        let left = _pendingCount();
        setTheme();
        registerTheme("broken", null);
        registerTheme("mine", null);
        _checkPending(this, left, pending);
    });

    it("should fail the request, rather than throw, and keep the theme when the theme is available", () => {
        setTheme(MINE);
        registerTheme("broken", createBroken());
        requestTheme("broken", null, done);

        assert.deepEqual(results, [[false, "Broken theme"]]);
        assert.equal(getTheme(), MINE);
    });

    it("should reject the promise, rather than throw, when the theme is available", () => {
        registerTheme("broken", createBroken());
        let promise = requestTheme("broken");

        assert.equal(getTheme(), ANSI_THEME);
        return assertRejected(promise, "Broken theme");
    });

    it("should fail the request when the theme is registered later, rather than wait for the timeout", () => {
        setTheme(MINE);
        requestTheme("broken", null, done);
        assert.equal(_registry().l.length, pending + 1);
        assert.equal(getTheme(), ANSI_THEME);

        registerTheme("broken", createBroken());
        assert.deepEqual(results, [[false, "Broken theme"]]);
        assert.equal(getTheme(), ANSI_THEME);

        // A theme that is registered later doesn't complete the failed request
        registerTheme("broken", MINE);
        assert.equal(getTheme(), ANSI_THEME);
    });

    it("should fail the requests without a timeout, and reject their promise, when the theme is registered later", () => {
        requestTheme("broken", null, done, 0);
        let promise = requestTheme("broken", null, null, 0);
        assert.equal(_registry().l.length, pending + 2);

        registerTheme("broken", createBroken());
        assert.deepEqual(results, [[false, "Broken theme"]]);
        assert.equal(promise.state, "rejected");
        return assertRejected(promise, "Broken theme");
    });

    describe("from the request bundle", () => {
        afterEach(function () {
            // The requests that the test left pending, before the request of the request bundle cancels them
            let left = _pendingCount();

            // Restore the default theme of every copy of chromacon (e.g. the other test bundles of the worker tests)
            requestThemeStub("ansi", null, () => {
                // Done
            });
            _checkPending(this, left, pending);
        });

        it("should reject the promise, rather than throw, when the theme is available", () => {
            registerTheme("broken", createBroken());
            let promise = requestThemeStub("broken");

            assert.equal(getTheme(), ANSI_THEME);
            assert.equal(_registry().g, null);
            return assertRejected(promise, "Broken theme");
        });

        it("should still use the theme with the other copies of chromacon, and fail the request, when a copy throws", () => {
            // A copy of chromacon (before this copy) that throws when it uses the theme
            let brokenCopy = (key: string | null) => {
                if (key && !_registry().t[key]) {
                    // Not available
                    return false;
                }

                if (key) {
                    throw new Error("Broken copy");
                }

                return true;
            };

            _registry().a.unshift({ deref: () => brokenCopy });
            try {
                requestThemeStub("mine", null, done);
                assert.deepEqual(results, []);

                registerTheme("mine", MINE);
            } finally {
                _removeActivator(brokenCopy);
            }

            assert.deepEqual(results, [[false, "Broken copy"]]);
            assert.equal(getTheme(), MINE);

            // The copies that are loaded later don't use the theme
            assert.equal(_registry().g, null);
        });

        it("should wait for the theme, rather than throw, when a copy throws as it uses the default theme", () => {
            // A copy of chromacon (e.g. of another version) that throws when it uses the default theme
            let brokenCopy = (key: string | null) => {
                if (!key) {
                    throw new Error("Broken copy");
                }

                return false;
            };

            _registry().a.unshift({ deref: () => brokenCopy });
            try {
                requestThemeStub("mine", null, done);
                assert.deepEqual(results, []);

                registerTheme("mine", MINE);
            } finally {
                _removeActivator(brokenCopy);
            }

            assert.deepEqual(results, [[true, undefined]]);
            assert.equal(getTheme(), MINE);
        });
    });
});

describe("Requested themes that register themselves again when they're used", () => {
    let pending: number;

    // A theme whose colorLevel getter registers it again (e.g. code that registers its theme as it's first used)
    function createAgain(reads: number[]): ITheme {
        let theme = createTheme("again");
        Object.defineProperty(theme, "colorLevel", {
            get: () => {
                reads[0]++;
                registerTheme("again", theme);
                return ColorLevel.Basic;
            }
        });

        return theme;
    }

    beforeEach(() => {
        pending = _pendingCount();
    });

    afterEach(function () {
        // The requests that the test left pending, before setTheme() cancels them
        let left = _pendingCount();
        setTheme();
        registerTheme("again", null);
        _checkPending(this, left, pending);
    });

    it("should use the theme in the same way when it's available and when it's registered after the request", () => {
        let used: any[] = [];
        arrForEach([true, false], (isAvailable) => {
            let reads = [0];
            let theme = createAgain(reads);
            let results: any[] = [];

            setTheme();
            registerTheme("again", isAvailable ? theme : null);
            requestTheme("again", null, (isUsed, reason) => {
                results.push([isUsed, _message(reason)]);
            });

            if (!isAvailable) {
                assert.deepEqual(results, []);
                registerTheme("again", theme);
            }

            assert.deepEqual(results, [[true, undefined]], "Available: " + isAvailable);
            assert.equal(getTheme(), theme, "Available: " + isAvailable);
            used.push(reads[0]);
        });

        // The theme's code doesn't use it again (e.g. as many times as the stack allows)
        assert.equal(used[1], used[0]);
    });

    it("should complete the pending requests in turn when the theme is registered after them", () => {
        let reads = [0];
        let theme = createAgain(reads);
        let other = createTheme("other");
        let results: any[] = [];

        requestTheme("again", null, (isUsed) => {
            results.push(["first", isUsed, getTheme() === theme]);
        });
        requestTheme("again", null, (isUsed) => {
            // The theme that the last callback sets is kept
            results.push(["second", isUsed, setTheme(other)]);
        });

        assert.deepEqual(results, []);
        registerTheme("again", theme);

        assert.deepEqual(results, [["first", true, true], ["second", true, true]]);
        assert.equal(getTheme(), other);
    });
});
