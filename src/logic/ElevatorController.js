import { STATES, DIRECTIONS, DOOR_STATES, CONFIG } from './constants.js';
import { RequestQueue } from './RequestQueue.js';

export class ElevatorController {
    constructor(onUpdate) {
        this.currentFloor = 0;
        this.exactPosition = 0;
        this.state = STATES.IDLE;
        this.direction = DIRECTIONS.NONE;
        this.doorState = DOOR_STATES.CLOSED;
        this.motorSpeed = 0.3;
        this.currentRPM = 0;
        this.overload = false;
        this.alertMessage = ""; // For prompts like "Close the door first"

        this.queue = new RequestQueue();
        this.onUpdate = onUpdate;

        this.idleTimer = null;
        this.movementInterval = null;
        this.previousDirectionBeforeEmergency = DIRECTIONS.NONE;
    }

    // --- Public API ---

    _canAcceptRequest(floor) {
        // Rule 1: Ignore all requests during Emergency Stop
        if (this.state === STATES.EMERGENCY_STOP) return false;

        // Rule 2: Ignore requests during active Overload
        if (this.overload) return false;

        // Rule 3: Ignore requests during Reset phases (Safety Return)
        if (this.alertMessage === "Returning to safety..." || this.alertMessage === "System Resetting...") {
            return false;
        }

        // Rule 4: If already at target floor with doors open/opening, ignore
        if (this.currentFloor === parseInt(floor) &&
            (this.doorState === DOOR_STATES.OPEN || this.doorState === DOOR_STATES.OPENING)) {
            return false;
        }

        return true;
    }

    requestInternal(floor) {
        if (!this._canAcceptRequest(floor)) return;

        const f = parseInt(floor);
        // Door Re-opening Logic: If pressed at current floor while closing
        if (this.currentFloor === f && this.doorState === DOOR_STATES.CLOSING) {
            this.transitionTo(STATES.DOOR_OPENING);
            return;
        }

        this.queue.addInternal(f);
        this.notify();
        this.processQueue();
    }

    requestExternal(floor, direction) {
        if (!this._canAcceptRequest(floor)) return;

        const f = parseInt(floor);
        // Door Re-opening Logic: If call matches current floor while closing
        if (this.currentFloor === f && this.doorState === DOOR_STATES.CLOSING) {
            this.transitionTo(STATES.DOOR_OPENING);
            return;
        }

        this.queue.addExternal(f, direction);
        this.notify();
        this.processQueue();
    }

    async openDoors() {
        if (this.state === STATES.EMERGENCY_STOP || this.state === STATES.IDLE || this.state === STATES.DOOR_OPEN) {
            await this.transitionTo(STATES.DOOR_OPENING);
        }
    }

    async closeDoors() {
        if (this.state === STATES.EMERGENCY_STOP || this.state === STATES.DOOR_OPEN) {
            await this.transitionTo(STATES.DOOR_CLOSING);
        }
    }

    async emergencyStop() {
        this.state = STATES.EMERGENCY_STOP;
        this.alertMessage = "EMERGENCY STOP ACTIVATED";
        this.stopMotor();
        this.notify();

        // Doors automatically open during emergency
        await this.transitionTo(STATES.DOOR_OPENING);
    }

    reset() {
        if (this.state !== STATES.EMERGENCY_STOP) return;

        if (this.doorState !== DOOR_STATES.CLOSED) {
            this.alertMessage = "CLOSE THE DOOR FIRST!";
            this.notify();
            return;
        }

        this.alertMessage = "System Resetting...";
        this.queue.clearInternal(); // Clear internal requests

        // Calculate reset target (nearest floor in previous direction)
        let target;
        if (this.previousDirectionBeforeEmergency === DIRECTIONS.UP) {
            target = Math.ceil(this.exactPosition);
        } else if (this.previousDirectionBeforeEmergency === DIRECTIONS.DOWN) {
            target = Math.floor(this.exactPosition);
        } else {
            target = Math.round(this.exactPosition);
        }
        target = Math.max(0, Math.min(CONFIG.TOTAL_FLOORS - 1, target));

        this.moveToFloor(target, true); // Slow movement
    }

    setMotorSpeed(speed) {
        this.motorSpeed = parseFloat(speed);
        this.notify();
    }

    // --- Internal Logic ---

    processQueue() {
        if (this.state !== STATES.IDLE) return;
        if (this.queue.isEmpty()) {
            this.direction = DIRECTIONS.NONE;
            this.startIdleTimer();
            this.notify();
            return;
        }

        this.stopIdleTimer();
        const nextStop = this.queue.getNextStop(this.currentFloor, this.direction);

        if (nextStop === this.currentFloor) {
            this.queue.remove(nextStop);
            this.transitionTo(STATES.DOOR_OPENING);
        } else {
            // Safety: Ensure doors are closed before movement
            if (this.doorState !== DOOR_STATES.CLOSED) {
                // If doors are already closing, we just wait.
                // If they are OPEN or OPENING, we trigger closing.
                if (this.doorState !== DOOR_STATES.CLOSING) {
                    this.transitionTo(STATES.DOOR_CLOSING);
                }
            } else {
                this.moveToFloor(nextStop);
            }
        }
    }

    async transitionTo(newState) {
        // Special handling for emergency state transitions (doors only)
        const isEmergency = this.state === STATES.EMERGENCY_STOP;

        // If we are in emergency, we only allow door transitions, and we STAY in EMERGENCY_STOP state
        // except for the reset move which will change the state.

        if (newState === STATES.DOOR_OPENING) {
            this.doorState = DOOR_STATES.OPENING;
            this.notify();
            await this.delay(CONFIG.DOOR_ANIMATION_DURATION);
            this.doorState = DOOR_STATES.OPEN;
            this.notify();

            // If NOT in emergency, auto-close after a delay
            if (!isEmergency) {
                await this.delay(CONFIG.DOOR_OPEN_DURATION);
                if (this.doorState === DOOR_STATES.OPEN && this.state !== STATES.EMERGENCY_STOP) {
                    this.transitionTo(STATES.DOOR_CLOSING);
                }
            }
        } else if (newState === STATES.DOOR_CLOSING) {
            this.doorState = DOOR_STATES.CLOSING;
            this.alertMessage = ""; // Clear any reset warnings once doors close
            this.notify();
            await this.delay(CONFIG.DOOR_ANIMATION_DURATION);
            this.doorState = DOOR_STATES.CLOSED;
            this.notify();

            if (!isEmergency) {
                this.state = STATES.IDLE;
                this.notify();
                this.processQueue();
            }
        } else if (newState === STATES.IDLE) {
            this.state = STATES.IDLE;
            this.direction = DIRECTIONS.NONE;
            this.notify();
            this.processQueue();
        }
    }

    moveToFloor(targetFloor, isSlowReset = false) {
        if (this.doorState !== DOOR_STATES.CLOSED) {
            console.error("Safety Violation: Cannot move with open doors!");
            return;
        }

        // Initialize movement state
        let currentTarget = targetFloor;
        const currentPos = this.exactPosition;

        if (currentTarget > currentPos) {
            this.direction = DIRECTIONS.UP;
            this.state = STATES.MOVING_UP;
        } else if (currentTarget < currentPos) {
            this.direction = DIRECTIONS.DOWN;
            this.state = STATES.MOVING_DOWN;
        } else {
            this.queue.remove(currentTarget);
            this.transitionTo(STATES.DOOR_OPENING);
            return;
        }

        this.previousDirectionBeforeEmergency = this.direction;
        this.alertMessage = isSlowReset ? "Returning to safety..." : "";

        const speed = isSlowReset ? 0.3 : this.motorSpeed;
        let lastTime = Date.now();

        this.stopMotor();
        this.movementInterval = setInterval(() => {
            if (this.state === STATES.EMERGENCY_STOP && !isSlowReset) {
                this.stopMotor();
                return;
            }

            const now = Date.now();
            const dt = (now - lastTime) / 1000;
            lastTime = now;

            // --- Dynamic Target Hook ---
            // Recalculate next stop mid-journey (Running Rules)
            if (!isSlowReset) {
                // COMMITMENT POINT: If we are closer than 0.2 floors to our current floor, 
                // we treat it as "passed" for intermediate stop purposes to avoid sudden jerks.
                const searchFloor = this.direction === DIRECTIONS.UP ?
                    this.exactPosition + 0.2 : this.exactPosition - 0.2;

                const nextStop = this.queue.getNextStop(searchFloor, this.direction);

                if (nextStop !== null) {
                    // Update our internal target if a closer stop is found in our path
                    if (this.direction === DIRECTIONS.UP && nextStop < currentTarget) {
                        currentTarget = nextStop;
                    } else if (this.direction === DIRECTIONS.DOWN && nextStop > currentTarget) {
                        currentTarget = nextStop;
                    }
                }

                // Simulate OVERLOAD if more than 5 requests are pending (Cabin capacity rule)
                const totalRequests = this.queue.getAllRequests().length;
                if (totalRequests > 5 && !this.overload) {
                    this.overload = true;
                    this.alertMessage = "OVERLOAD: PLEASE WAIT";
                } else if (totalRequests <= 3 && this.overload) {
                    this.overload = false;
                    this.alertMessage = "";
                }
            }

            // --- Physics Update ---
            const distToTarget = currentTarget - this.exactPosition;
            const sign = Math.sign(distToTarget);

            // Movement step for this frame
            // CONFIG.TRAVEL_TIME_PER_FLOOR (1000ms) means 1 floor per second at 1.0x
            const moveStep = sign * speed * dt;

            // Check if we reached (or would overshoot) the current target
            if (Math.abs(moveStep) >= Math.abs(distToTarget)) {
                this.exactPosition = currentTarget;
                this.currentFloor = currentTarget;
                this.stopMotor();

                this.queue.remove(currentTarget);
                this.alertMessage = "";

                // Reset state to allow new logic transitions
                this.state = STATES.IDLE;

                // Directional Persistence: We do NOT reset direction to NONE here.
                // We let processQueue decide if it's time to reverse.

                this.transitionTo(STATES.DOOR_OPENING);
            } else {
                this.exactPosition += moveStep;
                this.currentFloor = Math.round(this.exactPosition);
            }

            this.notify();
        }, 16);
    }

    stopMotor() {
        if (this.movementInterval) {
            clearInterval(this.movementInterval);
            this.movementInterval = null;
        }
    }

    startIdleTimer() {
        this.stopIdleTimer();
        if (this.currentFloor === 0) return;

        this.idleTimer = setTimeout(() => {
            this.requestExternal(0);
        }, CONFIG.IDLE_TIMEOUT_TO_GROUND);
    }

    stopIdleTimer() {
        if (this.idleTimer) {
            clearTimeout(this.idleTimer);
            this.idleTimer = null;
        }
    }

    calculateRPM() {
        if (this.state === STATES.EMERGENCY_STOP || this.state === STATES.IDLE) return 0;

        const isReset = this.alertMessage === "Returning to safety..." || this.alertMessage === "System Resetting...";
        const baseRPM = isReset ? 150 : 1200;
        // Removed random variation for a stable, high-end feel.
        return Math.floor(baseRPM * this.motorSpeed);
    }

    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    notify() {
        if (this.onUpdate) {
            this.onUpdate({
                currentFloor: this.currentFloor,
                exactPosition: this.exactPosition,
                state: this.state,
                direction: this.direction,
                doorState: this.doorState,
                motorSpeed: this.motorSpeed,
                currentRPM: this.calculateRPM(),
                overload: this.overload,
                queue: this.queue.getAllRequests(),
                internalQueue: this.queue.getInternalRequests(),
                externalQueue: this.queue.getExternalRequestsWithDir(),
                alertMessage: this.alertMessage
            });
        }
    }
}
