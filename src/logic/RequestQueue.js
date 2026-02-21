import { DIRECTIONS } from './constants.js';

export class RequestQueue {
    constructor() {
        this.internalRequests = new Set();
        this.externalUpRequests = new Set();
        this.externalDownRequests = new Set();
    }

    addInternal(floor) {
        this.internalRequests.add(parseInt(floor));
    }

    addExternal(floor, direction) {
        const f = parseInt(floor);
        if (direction === DIRECTIONS.UP) {
            this.externalUpRequests.add(f);
        } else if (direction === DIRECTIONS.DOWN) {
            this.externalDownRequests.add(f);
        }
    }

    remove(floor) {
        const f = parseInt(floor);
        this.internalRequests.delete(f);
        this.externalUpRequests.delete(f);
        this.externalDownRequests.delete(f);
    }

    clearInternal() {
        this.internalRequests.clear();
    }

    has(floor) {
        const f = parseInt(floor);
        return this.internalRequests.has(f) || this.externalUpRequests.has(f) || this.externalDownRequests.has(f);
    }

    hasExternal(floor, direction) {
        const f = parseInt(floor);
        if (direction === DIRECTIONS.UP) return this.externalUpRequests.has(f);
        if (direction === DIRECTIONS.DOWN) return this.externalDownRequests.has(f);
        return false;
    }

    isEmpty() {
        return this.internalRequests.size === 0 &&
            this.externalUpRequests.size === 0 &&
            this.externalDownRequests.size === 0;
    }

    getAllRequests() {
        return Array.from(new Set([
            ...this.internalRequests,
            ...this.externalUpRequests,
            ...this.externalDownRequests
        ]));
    }

    getExternalRequestsWithDir() {
        return {
            up: Array.from(this.externalUpRequests),
            down: Array.from(this.externalDownRequests)
        };
    }

    getInternalRequests() {
        return Array.from(this.internalRequests);
    }

    getNextStop(currentFloor, currentDirection) {
        if (this.isEmpty()) return null;

        const allFloors = this.getAllRequests().sort((a, b) => a - b);

        if (currentDirection === DIRECTIONS.UP) {
            // Find floors above us that are either internal or external UP calls
            const nextUp = allFloors.find(f => f >= currentFloor &&
                (this.internalRequests.has(f) || this.externalUpRequests.has(f)));

            if (nextUp !== undefined) return nextUp;

            // If no matches, go to the absolute highest request
            return allFloors[allFloors.length - 1];
        } else if (currentDirection === DIRECTIONS.DOWN) {
            // Find floors below us that are either internal or external DOWN calls
            const nextDown = [...allFloors].reverse().find(f => f <= currentFloor &&
                (this.internalRequests.has(f) || this.externalDownRequests.has(f)));

            if (nextDown !== undefined) return nextDown;

            // If no matches, go to the absolute lowest request
            return allFloors[0];
        }

        // Closest floor
        return allFloors.reduce((prev, curr) =>
            Math.abs(curr - currentFloor) < Math.abs(prev - currentFloor) ? curr : prev
        );
    }
}
