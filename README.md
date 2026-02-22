# Lift Simulator

A high-fidelity, interactive elevator simulation built with modern web technologies. This project features a professional-grade engineering console, real-time physics-based movement, and complex elevator logic.

![Lift Simulator Preview](https://github.com/user-attachments/assets/your-screenshot-placeholder.png)

## 🚀 Features

- **High-Fidelity Simulation**: 8-floor hoistway with realistic mechanical components and physics-based movement.
- **Traction Motor Console**: Real-time RPM display and traction frequency modulation.
- **Advanced Request Logic**: Sophisticated `ElevatorController` with directional persistence and optimized request queuing.
- **Interactive Command Center**:
  - **Deck Selection Matrix**: Internal floor call buttons.
  - **Door Control**: Manual Open/Close overrides.
  - **Emergency Systems**: Functional Emergency Stop and Reset protocols.
- **Ambient Audio Layer**: Immersive sound effects for movement, door operations, and notifications.
- **Live Telemetry**: Real-time feedback on service state, vector (direction), and door security status.

## 🛠️ Technology Stack

- **Core**: Vanilla JavaScript (ES Modules)
- **Frontend Architecture**: Vite
- **Styling**: Tailwind CSS v4 (Alpha/Next)
- **Logic**: Event-driven modular architecture
  - `ElevatorController.js`: Core simulation logic
  - `RequestQueue.js`: Optimized dispatching algorithm
  - `AudioManager.js`: Managed ambient soundscapes

## 📦 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher recommended)
- [npm](https://www.npmjs.com/)

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/your-username/lift-simulator.git
   cd lift-simulator
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

4. Build for production:
   ```bash
   npm run build
   ```

## 🏗️ Project Structure

```text
├── src/
│   ├── logic/          # Core simulation & controller logic
│   ├── ui/             # UI component management
│   ├── main.js         # Application entry point
│   ├── style.css       # Global styles & Tailwind directives
│   └── counter.js      # Utility components
├── public/             # Static assets (Audio, SVGs)
├── index.html          # Main entry point
└── vite.config.js      # Build configuration
```

## ⚙️ This Project is just for simulation purpose.

