# Soma Cube Solver (3D Puzzle Algorithm)

#### Description:
![demo](./img/demo.png)
Video Link: https://www.threads.com/@sky_cosmos__/post/DKFgKe0TXNP?hl=zh-tw

A sophisticated 3D puzzle solver web application that utilizes **heuristic backtracking algorithms** to solve the classic Soma Cube puzzle. Built with **Three.js** for real-time 3D visualization, this project demonstrates the intersection of algorithmic logic and interactive computer graphics.

## Project Overview

The Soma Cube is a dissection puzzle consisting of seven unique pieces made out of unit cubes. The goal is to assemble these pieces into a 3x3x3 cube. This project solves this NP-complete combinatorial problem in real-time within the browser.

Unlike simple brute-force solvers, this application implements an intelligent **Heuristic Backtracking** algorithm. It prioritizes placing pieces in "difficult" spots (corners and edges) first to prune the search tree efficiently, reducing the solve time from potential minutes to milliseconds.

## Development Methodology: Specification-Driven Development

This project was built using a modern **Specification-Driven** approach, where I acted as the System Architect, defining the data structures and algorithmic logic, while utilizing AI tools (LLMs) for implementation acceleration.

### 1. Data Structure Design (Abstraction)
The core challenge was translating physical shapes into a computable format. I devised a **3D Coordinate System** where each piece is defined by a set of relative `(x, y, z)` vectors.
* *Example*: The "Blue" piece is mathematically defined as `[[0,0,0], [1,0,0], [1,0,1], [0,1,0]]`.
* This abstraction allows for efficient rotation matrices and collision detection using `Set` data structures for O(1) lookups.

### 2. Algorithmic Logic
I designed a two-phase solving strategy:
1.  **Pre-calculation**: Before solving, the system generates all 24 possible 3D rotations for every piece to create a lookup table.
2.  **Heuristic Search**: A recursive backtracking function explores the state space. I implemented a scoring heuristic that prioritizes placement in corners and adjacent slots to "fail fast" and prune invalid branches early.

### 3. AI-Assisted Implementation
I utilized AI tools to translate these specific logical requirements into JavaScript and to handle the boilerplate code for the Three.js rendering engine. This allowed me to focus on the high-level logic and user experience design.

## Key Features

* **Advanced Solver**: Uses recursive backtracking with pruning to find solutions in real-time.
* **3D Visualization**: Interactive Three.js scene allowing users to rotate, zoom, and inspect the cube from any angle.
* **State Management**: Tracks and visualizes the internal state of the algorithm (attempts, backtracks, and current piece trial).
* **Multiple Solutions**: Capable of finding and archiving multiple distinct solutions to the puzzle.
* **Responsive UI**: Clean interface with real-time logs and animation speed controls.

## Technical Stack

* **Frontend**: HTML5, CSS3 (Glassmorphism design)
* **Logic**: Vanilla JavaScript (ES6+)
* **Graphics**: Three.js (WebGL)
* **Algorithm**: Depth-First Search (DFS) with Heuristics

## How to Run

1.  Simply open `index.html` in any modern web browser.
2.  For the best experience (to avoid CORS issues with textures if added later), run a local server:
    ```bash
    python -m http.server 8000
    ```