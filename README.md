# 3D Puzzle Solver (Soma Cube)

A sophisticated 3D puzzle solver built with Three.js that can intelligently solve Soma cube puzzles with beautiful visualizations and real-time animations.

## Features

### 🧩 **Advanced Solver**
- **Intelligent Algorithm**: Uses heuristic backtracking with position scoring
- **Multiple Solutions**: Finds and manages multiple unique solutions
- **Real-time Progress**: Live statistics and piece placement tracking
- **Optimization**: Efficient pruning and constraint satisfaction

### 🎨 **3D Visualization**
- **Interactive 3D Scene**: Mouse controls for rotation and zoom
- **Smooth Animations**: Piece dropping and removal with easing effects
- **Visual Feedback**: Color-coded pieces with wireframes and transparency
- **Dynamic UI**: Real-time status updates and progress indicators

### 🎮 **User Interface**
- **Solver Controls**: Start, stop, clear, and find multiple solutions
- **Speed Adjustment**: Configurable animation speed (极快 to 很慢)
- **Solution Navigation**: Browse through found solutions with prev/next
- **Activity Log**: Timestamped log with color-coded messages
- **Statistics Panel**: Live solving metrics and piece status

## Quick Start

### 1. **Simple Setup** (Recommended)
```bash
# Just open the HTML file in any modern browser
open index.html
```

### 2. **Local Server** (For development)
```bash
# Using Python
python -m http.server 8000
# Then visit: http://localhost:8000

# Using Node.js
npx http-server
# Then visit: http://localhost:8080
```

### 3. **Live Server** (VS Code)
```bash
# Install Live Server extension in VS Code
# Right-click index.html -> "Open with Live Server"
```

## File Structure

```
soma-cube-solver/
├── index.html          # Main HTML file
├── styles.css          # All CSS styles
├── script.js           # All JavaScript logic
└── README.md           # This file
```

## How to Use

1. **Start Solving**: Click "開始求解" to begin the solving process
2. **Watch Progress**: Monitor the real-time statistics and piece placement
3. **Control Speed**: Adjust animation speed with the slider
4. **Find Multiple Solutions**: Click "尋找多解" to discover different solutions
5. **Navigate Solutions**: Use ◀ ▶ buttons to browse through solutions
6. **Auto-play**: Click "🎬 循環播放" to automatically cycle through all solutions

## Technical Details

### Architecture
- **Frontend**: Vanilla JavaScript with Three.js for 3D rendering
- **Algorithm**: Constraint satisfaction with backtracking and heuristics
- **Data Structure**: Coordinate-based piece representation with rotations
- **Performance**: Optimized with position scoring and search pruning

### Solver Algorithm
1. **Orientation Generation**: Creates all 24 possible rotations for each piece
2. **Position Scoring**: Prioritizes corners, edges, and adjacent placements
3. **Backtracking**: Systematically tries piece placements with intelligent pruning
4. **Duplicate Detection**: Prevents redundant solutions using normalized signatures

### Browser Compatibility
- ✅ Chrome 60+
- ✅ Firefox 55+
- ✅ Safari 12+
- ✅ Edge 79+

## Development

### Code Organization
- **`AdvancedSolver`**: Core solving algorithm and logic
- **Three.js Functions**: 3D scene setup and rendering
- **UI Functions**: Interface updates and user interactions
- **Animation Functions**: Smooth piece movements and effects

### Key Functions
```javascript
// Solver
startSolving()           // Begin puzzle solving
findAllSolutions()       // Find multiple unique solutions
stopSolving()            // Halt solving process

// Visualization  
animatePlacePiece()      // Animate piece placement
animateRemovePiece()     // Animate piece removal
initThreeJS()            // Initialize 3D scene

// UI Management
updateStats()            // Update statistics display
updateSolutionNav()      // Update solution navigation
addLog()                 // Add timestamped log entry
```

## Puzzle Pieces

The Soma cube consists of 7 unique pieces made of connected unit cubes:

- **粉 (Pink)**: L-shaped tetromino (4 cubes)
- **綠 (Green)**: Z-shaped tetromino (4 cubes)  
- **橘 (Orange)**: T-shaped tetromino (4 cubes)
- **紅 (Red)**: T-shaped tetromino (4 cubes)
- **黃 (Yellow)**: V-shaped triomino (3 cubes)
- **紫 (Purple)**: L-shaped tetromino (4 cubes)
- **藍 (Blue)**: Z-shaped tetromino (4 cubes)

Total: 27 unit cubes forming a 3×3×3 cube

## Performance Notes

- **Solving Time**: Typically 1-10 seconds depending on piece order
- **Memory Usage**: Optimized Three.js object management
- **Animation**: Smooth 60fps rendering with requestAnimationFrame
- **Responsiveness**: Non-blocking asynchronous solving process

## Troubleshooting

### Common Issues
1. **Slow Performance**: Try reducing animation speed or clearing browser cache
2. **No Solutions Found**: The solver has a maximum attempt limit for performance
3. **Visual Glitches**: Ensure hardware acceleration is enabled in browser
4. **File Loading Issues**: Use a local server if opening directly doesn't work

### Browser Console
Enable developer tools (F12) to see detailed logs and performance metrics.

## Credits

- **Three.js**: 3D graphics library
- **Algorithm**: Custom heuristic backtracking implementation
- **Design**: Modern glassmorphism UI with gradient backgrounds
- **Puzzle**: Based on the classic Soma cube puzzle by Piet Hein

## License

MIT License - Feel free to use and modify for educational purposes. 