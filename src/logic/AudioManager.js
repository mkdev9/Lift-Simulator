export class AudioManager {
    constructor() {
        this.audioContext = null;
        this.sirenOsc1 = null;
        this.sirenOsc2 = null;
        this.pulseGain = null;
        this.isRunning = false;
    }

    init() {
        if (this.audioContext) return;
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }

    startSiren() {
        this.init();
        if (this.isRunning) return;
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }

        this.isRunning = true;

        // Alarm Oscillator (Clean high-pitched beep)
        this.sirenOsc1 = this.audioContext.createOscillator();
        this.sirenOsc1.type = 'square';
        this.sirenOsc1.frequency.setValueAtTime(950, this.audioContext.currentTime);

        // Pulsing Gain
        this.pulseGain = this.audioContext.createGain();
        this.pulseGain.connect(this.audioContext.destination);
        this.sirenOsc1.connect(this.pulseGain);

        const now = this.audioContext.currentTime;
        this.pulseGain.gain.setValueAtTime(0, now);

        // Fast, short pulses: 0.15s on, 0.1s off
        const interval = 0.25;
        for (let i = 0; i < 1000; i++) {
            this.pulseGain.gain.setTargetAtTime(0.1, now + i * interval, 0.005);
            this.pulseGain.gain.setTargetAtTime(0, now + i * interval + 0.15, 0.005);
        }

        this.sirenOsc1.start();
    }

    stopSiren() {
        if (!this.isRunning) return;

        if (this.sirenOsc1) {
            this.sirenOsc1.stop();
            this.sirenOsc1.disconnect();
        }
        if (this.sirenOsc2) {
            this.sirenOsc2.stop();
            this.sirenOsc2.disconnect();
        }
        if (this.pulseGain) {
            this.pulseGain.disconnect();
        }

        this.isRunning = false;
    }
}

export const audioManager = new AudioManager();
