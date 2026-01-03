/*
 * ACKNOWLEDGEMENT:
 * The backtracking algorithm logic and the position scoring heuristic
 * were implemented with the assistance of AI tools to optimize the 
 * search space pruning. The 3D visualization using Three.js was 
 * integrated to demonstrate the algorithmic process visually.
 */

// Global Variables
let scene, camera, renderer;
let pieceGroups = {};
let solver = null;
let solverWorking = false;
let allSolutions = [];
let currentSolutionIndex = 0;
let animationSpeed = 500;
let autoPlayInterval = null;

// Piece Data (Transformed to English Keys)
const piecesData = {
    "Pink":   { coords: [[0,0,0], [0,1,0], [0,2,0], [1,0,0]], color: 0xff69b4 },
    "Green":  { coords: [[0,0,0], [0,1,0], [1,1,0], [1,2,0]], color: 0x32cd32 },
    "Orange": { coords: [[0,0,0], [0,0,1], [0,1,0], [1,0,0]], color: 0xff8c00 },
    "Red":    { coords: [[0,0,0], [0,1,0], [0,2,0], [1,1,0]], color: 0xff0000 },
    "Yellow": { coords: [[0,0,0], [0,1,0], [1,0,0]], color: 0xffff00 },
    "Purple": { coords: [[0,0,0], [0,0,1], [0,1,0], [1,1,0]], color: 0x9932cc },
    "Blue":   { coords: [[0,0,0], [1,0,0], [1,0,1], [0,1,0]], color: 0x0066ff }
};

// Heuristic Solver Class
class AdvancedSolver {
    constructor() {
        this.targetSize = [3, 3, 3];
        this.occupiedSpace = new Set();
        this.solution = {};
        this.attempts = 0;
        this.backtracks = 0;
        this.maxAttempts = 10000;
        this.allOrientations = {};
        this.solving = false;
        this.onStep = null;
        this.startTime = 0;
    }

    async generateOrientations() {
        for (let [name, data] of Object.entries(piecesData)) {
            this.allOrientations[name] = this.getAllOrientations(data.coords);
            // Optional: Log generation details if needed
            // addLog(`${name}: ${this.allOrientations[name].length} orientations`, 'info');
            await this.sleep(10); // Minimal delay
        }
    }

    getAllOrientations(coords) {
        const unique = new Set();
        let current = [...coords];
        
        for (let x = 0; x < 4; x++) {
            let afterY = [...current];
            for (let y = 0; y < 4; y++) {
                let afterZ = [...afterY];
                for (let z = 0; z < 4; z++) {
                    const normalized = this.normalize(afterZ);
                    unique.add(JSON.stringify(normalized));
                    afterZ = this.rotateZ90(afterZ);
                }
                afterY = this.rotateY90(afterY);
            }
            current = this.rotateX90(current);
        }
        
        return Array.from(unique).map(s => JSON.parse(s));
    }

    rotateX90(coords) {
        return coords.map(([x, y, z]) => [x, -z, y]);
    }

    rotateY90(coords) {
        return coords.map(([x, y, z]) => [z, y, -x]);
    }

    rotateZ90(coords) {
        return coords.map(([x, y, z]) => [-y, x, z]);
    }

    normalize(coords) {
        if (coords.length === 0) return [];
        const minX = Math.min(...coords.map(c => c[0]));
        const minY = Math.min(...coords.map(c => c[1]));
        const minZ = Math.min(...coords.map(c => c[2]));
        return coords.map(([x, y, z]) => [x - minX, y - minY, z - minZ])
                    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    }

    calculatePositionScore(pos) {
        const [x, y, z] = pos;
        let score = 0;
        
        // Prefer corners
        const isCorner = [x, y, z].filter(coord => coord === 0 || coord === 2).length >= 2;
        if (isCorner) score += 3;
        
        // Prefer edges
        const edgeCount = [x, y, z].filter(coord => coord === 0 || coord === 2).length;
        score += edgeCount;
        
        // Prefer adjacent to existing pieces
        let adjacentCount = 0;
        for (let [dx, dy, dz] of [[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]]) {
            const neighbor = `${x+dx},${y+dy},${z+dz}`;
            if (this.occupiedSpace.has(neighbor)) {
                adjacentCount++;
            }
        }
        score += adjacentCount * 2;
        
        return score;
    }

    getBestEmptyPositions(limit = 2) {
        const positions = [];
        for (let x = 0; x < 3; x++) {
            for (let y = 0; y < 3; y++) {
                for (let z = 0; z < 3; z++) {
                    const posStr = `${x},${y},${z}`;
                    if (!this.occupiedSpace.has(posStr)) {
                        const score = this.calculatePositionScore([x, y, z]);
                        positions.push({ score, pos: [x, y, z] });
                    }
                }
            }
        }
        
        positions.sort((a, b) => b.score - a.score);
        return positions.slice(0, limit).map(p => p.pos);
    }

    canPlacePiece(coords, offset) {
        for (let [x, y, z] of coords) {
            const fx = x + offset[0];
            const fy = y + offset[1]; 
            const fz = z + offset[2];
            
            if (fx < 0 || fx >= 3 || fy < 0 || fy >= 3 || fz < 0 || fz >= 3) {
                return false;
            }
            
            if (this.occupiedSpace.has(`${fx},${fy},${fz}`)) {
                return false;
            }
        }
        return true;
    }

    async placePiece(pieceName, coords, offset) {
        const finalCoords = [];
        for (let [x, y, z] of coords) {
            const final = [x + offset[0], y + offset[1], z + offset[2]];
            finalCoords.push(final);
            this.occupiedSpace.add(`${final[0]},${final[1]},${final[2]}`);
        }
        this.solution[pieceName] = finalCoords;

        if (this.onStep) {
            await this.onStep('place', pieceName, finalCoords);
        }
    }

    async removePiece(pieceName) {
        if (this.solution[pieceName]) {
            for (let coord of this.solution[pieceName]) {
                this.occupiedSpace.delete(`${coord[0]},${coord[1]},${coord[2]}`);
            }
            delete this.solution[pieceName];

            if (this.onStep) {
                await this.onStep('remove', pieceName);
            }
        }
    }

    async solve(pieceOrder = null) {
        this.solving = true;
        this.attempts = 0;
        this.backtracks = 0;
        this.startTime = Date.now();
        this.occupiedSpace.clear();
        this.solution = {};

        // Default order optimized for English keys
        if (!pieceOrder) {
            pieceOrder = ["Orange", "Purple", "Blue", "Pink", "Green", "Red", "Yellow"];
        }

        const success = await this.backtrackSolve(pieceOrder);
        this.solving = false;
        return success;
    }

    async backtrackSolve(remainingPieces) {
        if (!this.solving) return false;

        this.attempts++;
        
        if (this.attempts > this.maxAttempts) {
            return false;
        }

        if (this.onStep && this.attempts % 5 === 0) {
            await this.onStep('progress', null, null, {
                attempts: this.attempts,
                backtracks: this.backtracks,
                placed: Object.keys(this.solution).length
            });
        }

        if (remainingPieces.length === 0) {
            return this.occupiedSpace.size === 27;
        }

        const bestPositions = this.getBestEmptyPositions(2);
        if (bestPositions.length === 0) return false;

        const pieceName = remainingPieces[0];
        const remaining = remainingPieces.slice(1);

        if (this.onStep) {
            await this.onStep('trying', pieceName);
        }

        const pieceOrientations = this.allOrientations[pieceName];

        const options = [];
        for (let i = 0; i < pieceOrientations.length; i++) {
            const coords = pieceOrientations[i];
            for (let targetPos of bestPositions) {
                if (coords.length > 0) {
                    const firstCube = coords[0];
                    const offset = [
                        targetPos[0] - firstCube[0],
                        targetPos[1] - firstCube[1],
                        targetPos[2] - firstCube[2]
                    ];
                    
                    if (this.canPlacePiece(coords, offset)) {
                        let quality = 0;
                        for (let [x, y, z] of coords) {
                            const finalPos = [x + offset[0], y + offset[1], z + offset[2]];
                            quality += this.calculatePositionScore(finalPos);
                        }
                        options.push({ quality, coords, offset });
                    }
                }
            }
        }

        options.sort((a, b) => b.quality - a.quality);
        
        for (let option of options.slice(0, 3)) {
            await this.placePiece(pieceName, option.coords, option.offset);
            
            if (await this.backtrackSolve(remaining)) {
                return true;
            }
            
            await this.removePiece(pieceName);
            this.backtracks++;
        }

        return false;
    }

    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

// Three.js Initialization
function initThreeJS() {
    const container = document.getElementById('canvas-container');
    
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);

    camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
    camera.position.set(6, 6, 6);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0x404040, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 10, 5);
    directionalLight.castShadow = true;
    scene.add(directionalLight);

    const gridHelper = new THREE.GridHelper(6, 6, 0x444444, 0x222222);
    scene.add(gridHelper);

    addPuzzleFrame();
    setupMouseControls();
    
    window.addEventListener('resize', onWindowResize);
    animate();
}

function addPuzzleFrame() {
    const frameGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(3, 3, 3));
    const frameMaterial = new THREE.LineBasicMaterial({ 
        color: 0x00ff88, 
        linewidth: 2,
        transparent: true,
        opacity: 0.6
    });
    const frame = new THREE.LineSegments(frameGeometry, frameMaterial);
    frame.position.set(1, 1, 1);
    scene.add(frame);
}

function setupMouseControls() {
    let isMouseDown = false;
    let mouseX = 0, mouseY = 0;

    renderer.domElement.addEventListener('mousedown', (event) => {
        isMouseDown = true;
        mouseX = event.clientX;
        mouseY = event.clientY;
    });

    renderer.domElement.addEventListener('mousemove', (event) => {
        if (!isMouseDown) return;

        const deltaX = event.clientX - mouseX;
        const deltaY = event.clientY - mouseY;

        const spherical = new THREE.Spherical();
        spherical.setFromVector3(camera.position);
        spherical.theta -= deltaX * 0.01;
        spherical.phi += deltaY * 0.01;
        spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, spherical.phi));

        camera.position.setFromSpherical(spherical);
        camera.lookAt(1, 1, 1);
        
        mouseX = event.clientX;
        mouseY = event.clientY;
    });

    renderer.domElement.addEventListener('mouseup', () => {
        isMouseDown = false;
    });

    renderer.domElement.addEventListener('wheel', (event) => {
        const scale = event.deltaY > 0 ? 1.1 : 0.9;
        camera.position.multiplyScalar(scale);
        camera.lookAt(1, 1, 1);
    });
}

function onWindowResize() {
    const container = document.getElementById('canvas-container');
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
}

function animate() {
    requestAnimationFrame(animate);
    renderer.render(scene, camera);
}

// Cube Creation
function createCube(x, y, z, color, opacity = 0.9) {
    const geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    const material = new THREE.MeshLambertMaterial({ 
        color: color,
        transparent: true,
        opacity: opacity
    });
    
    const cube = new THREE.Mesh(geometry, material);
    cube.position.set(x, y, z);
    cube.castShadow = true;

    const edges = new THREE.EdgesGeometry(geometry);
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0x000000 });
    const wireframe = new THREE.LineSegments(edges, lineMaterial);
    cube.add(wireframe);

    return cube;
}

function createPieceGroup(pieceName, coords, temporary = false) {
    const group = new THREE.Group();
    const color = piecesData[pieceName].color;
    const opacity = temporary ? 0.5 : 0.9;
    
    coords.forEach(([x, y, z]) => {
        const cube = createCube(x, y, z, color, opacity);
        group.add(cube);
    });

    return group;
}

// Animations
async function animatePlacePiece(pieceName, coords) {
    return new Promise((resolve) => {
        if (pieceGroups[pieceName]) {
            scene.remove(pieceGroups[pieceName]);
        }

        const group = createPieceGroup(pieceName, coords);
        group.position.y = 8;
        scene.add(group);
        pieceGroups[pieceName] = group;

        const targetY = 0;
        const duration = animationSpeed;
        const startTime = Date.now();
        const startY = group.position.y;

        function animateFrame() {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const easeOut = 1 - Math.pow(1 - progress, 3);
            
            group.position.y = startY + (targetY - startY) * easeOut;

            if (progress < 1) {
                requestAnimationFrame(animateFrame);
            } else {
                resolve();
            }
        }
        animateFrame();
    });
}

async function animateRemovePiece(pieceName) {
    return new Promise((resolve) => {
        const group = pieceGroups[pieceName];
        if (!group) {
            resolve();
            return;
        }

        const duration = animationSpeed / 2;
        const startTime = Date.now();
        const startY = group.position.y;
        const targetY = 8;

        function animateFrame() {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const easeIn = Math.pow(progress, 2);
            
            group.position.y = startY + (targetY - startY) * easeIn;
            group.children.forEach(cube => {
                cube.material.opacity = 1 - progress;
            });

            if (progress < 1) {
                requestAnimationFrame(animateFrame);
            } else {
                scene.remove(group);
                delete pieceGroups[pieceName];
                resolve();
            }
        }
        animateFrame();
    });
}

// UI Helpers
function addLog(message, type = 'info') {
    const logPanel = document.getElementById('log-panel');
    const entry = document.createElement('div');
    entry.className = `log-entry log-${type}`;
    // Add current time string for logs
    entry.textContent = `${new Date().toLocaleTimeString('en-US', {hour12: false})}: ${message}`;
    logPanel.appendChild(entry);
    logPanel.scrollTop = logPanel.scrollHeight;
    
    while (logPanel.children.length > 50) {
        logPanel.removeChild(logPanel.firstChild);
    }
}

function updatePieceStatus() {
    const container = document.getElementById('piece-status');
    container.innerHTML = '';
    
    Object.keys(piecesData).forEach(pieceName => {
        const item = document.createElement('div');
        item.className = 'piece-item';
        
        if (solver && solver.solution[pieceName]) {
            item.classList.add('placed');
        } else if (solver && solver.currentTrying === pieceName) {
            item.classList.add('trying');
        }
        
        const colorDot = document.createElement('div');
        colorDot.className = 'color-dot';
        colorDot.style.backgroundColor = `#${piecesData[pieceName].color.toString(16).padStart(6, '0')}`;
        
        const name = document.createElement('span');
        name.textContent = pieceName;
        
        item.appendChild(colorDot);
        item.appendChild(name);
        container.appendChild(item);
    });
}

function updateStats() {
    document.getElementById('placed-pieces').textContent = Object.keys(pieceGroups).length;
    document.getElementById('solutions-found').textContent = allSolutions.length;
    document.getElementById('current-piece').textContent = solver?.currentTrying || 'None';
}

function updateSolverStatus(status, attempts = 0, backtracks = 0, time = 0) {
    document.getElementById('solver-status').textContent = status;
    document.getElementById('attempts-count').textContent = attempts.toLocaleString();
    document.getElementById('backtrack-count').textContent = backtracks.toLocaleString();
    document.getElementById('solve-time').textContent = `${time}ms`;
}

function updateProgress(progress) {
    document.getElementById('progress-fill').style.width = `${progress}%`;
}

// Main Functions
async function startSolving() {
    if (solverWorking) return;
    
    solverWorking = true;
    document.getElementById('solve-btn').disabled = true;
    document.getElementById('solve-btn').classList.add('solving');
    document.getElementById('stop-btn').disabled = false;
    
    clearPuzzle();
    addLog('Initializing Solver...', 'info');
    updateSolverStatus('Initializing...');
    
    try {
        solver = new AdvancedSolver();
        
        // Setup Callback
        solver.onStep = async (action, pieceName, coords, stats) => {
            if (!solverWorking) return;
            
            switch (action) {
                case 'place':
                    await animatePlacePiece(pieceName, coords);
                    addLog(`Placed ${pieceName}`, 'success');
                    break;
                case 'remove':
                    await animateRemovePiece(pieceName);
                    addLog(`Backtracking (Removed ${pieceName})`, 'warning');
                    break;
                case 'trying':
                    solver.currentTrying = pieceName;
                    addLog(`Trying ${pieceName}...`, 'info');
                    break;
                case 'progress':
                    if (stats) {
                        updateSolverStatus('Solving...', stats.attempts, stats.backtracks, 
                                         Date.now() - solver.startTime);
                        updateProgress((stats.placed / 7) * 100);
                    }
                    break;
            }
            
            updatePieceStatus();
            updateStats();
        };
        
        // Generate Orientations
        await solver.generateOrientations();
        
        addLog('Starting Solver...', 'info');
        updateSolverStatus('Running...');
        
        const success = await solver.solve();
        
        if (success && solverWorking) {
            addLog('✅ Solution Found!', 'success');
            updateSolverStatus('Success', solver.attempts, solver.backtracks, 
                             Date.now() - solver.startTime);
            updateProgress(100);
            
            // Check for duplicates
            const solutionKey = Object.keys(solver.solution)
                .map(piece => `${piece}:${JSON.stringify(solver.solution[piece].sort())}`)
                .sort().join('|');
            
            const isDuplicate = allSolutions.some(sol => sol.key === solutionKey);
            
            if (!isDuplicate) {
                const solutionCopy = {
                    key: solutionKey,
                    solution: JSON.parse(JSON.stringify(solver.solution)),
                    attempts: solver.attempts,
                    time: Date.now() - solver.startTime
                };
                allSolutions.push(solutionCopy);
                currentSolutionIndex = allSolutions.length - 1;
                addLog(`Solution Saved (#${allSolutions.length})`, 'success');
            } else {
                addLog('⚠️ Duplicate Solution Found', 'warning');
                const existingIndex = allSolutions.findIndex(sol => sol.key === solutionKey);
                if (existingIndex !== -1) {
                    currentSolutionIndex = existingIndex;
                }
            }
            
            updateSolutionNav();
            
            document.getElementById('solve-btn').classList.remove('solving');
            document.getElementById('solve-btn').classList.add('success');
        } else if (solverWorking) {
            addLog('❌ No Solution Found', 'error');
            updateSolverStatus('Failed', solver.attempts, solver.backtracks,
                             Date.now() - solver.startTime);
        }
        
    } catch (error) {
        console.error(error);
        addLog(`Error: ${error.message}`, 'error');
        updateSolverStatus('Error');
    } finally {
        solverWorking = false;
        document.getElementById('solve-btn').disabled = false;
        document.getElementById('stop-btn').disabled = true;
        
        setTimeout(() => {
            document.getElementById('solve-btn').classList.remove('solving', 'success');
        }, 3000);
    }
}

function stopSolving() {
    if (solver) {
        solver.solving = false;
    }
    solverWorking = false;
    addLog('Stopped by User', 'warning');
    updateSolverStatus('Stopped');
}

function clearPuzzle() {
    Object.values(pieceGroups).forEach(group => scene.remove(group));
    pieceGroups = {};
    
    updateStats();
    updatePieceStatus();
    updateProgress(0);
    addLog('Puzzle Cleared', 'info');
}

async function findAllSolutions() {
    if (solverWorking) return;
    
    solverWorking = true;
    allSolutions = [];
    currentSolutionIndex = 0;
    
    addLog('Finding Multiple Solutions...', 'info');
    updateSolverStatus('Searching...');
    
    const maxSolutions = 5;
    const maxAttempts = 15;
    
    for (let attempt = 0; attempt < maxAttempts && allSolutions.length < maxSolutions; attempt++) {
        if (!solverWorking) break;
        
        addLog(`Attempt ${attempt + 1}`, 'info');
        clearPuzzle();
        
        solver = new AdvancedSolver();
        solver.onStep = async (action, pieceName, coords) => {
            if (action === 'place') {
                await animatePlacePiece(pieceName, coords);
            } else if (action === 'remove') {
                await animateRemovePiece(pieceName);
            }
            updateStats();
        };
        
        await solver.generateOrientations();
        
        // Randomize order for different solutions
        let pieceOrder = Object.keys(piecesData);
        if (attempt === 0) {
             // Standard order
            pieceOrder = ["Orange", "Purple", "Blue", "Pink", "Green", "Red", "Yellow"];
        } else {
            // Shuffle
            for (let i = pieceOrder.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [pieceOrder[i], pieceOrder[j]] = [pieceOrder[j], pieceOrder[i]];
            }
        }
        
        const success = await solver.solve(pieceOrder);
        
        if (success) {
            const solutionKey = Object.keys(solver.solution)
                .map(piece => `${piece}:${JSON.stringify(solver.solution[piece].sort())}`)
                .sort()
                .join('|');
            
            const isDuplicate = allSolutions.some(sol => sol.key === solutionKey);
            
            if (!isDuplicate) {
                const solutionCopy = {
                    key: solutionKey,
                    solution: JSON.parse(JSON.stringify(solver.solution)),
                    attempts: solver.attempts,
                    time: Date.now() - solver.startTime
                };
                allSolutions.push(solutionCopy);
                addLog(`✅ Found Solution #${allSolutions.length}`, 'success');
            } else {
                addLog('⚠️ Duplicate Found', 'warning');
            }
        }
    }
    
    solverWorking = false;
    addLog(`Finished. Found ${allSolutions.length} solutions.`, 'success');
    updateSolverStatus(`Found ${allSolutions.length}`);
    
    if (allSolutions.length > 0) {
        currentSolutionIndex = 0;
        const firstSolution = allSolutions[0];
        if (firstSolution && firstSolution.solution) {
            showSolution(firstSolution.solution);
        }
        updateSolutionNav();
    }
}

function showSolution(solutionData) {
    clearPuzzle();
    
    if (!solutionData || typeof solutionData !== 'object') {
        addLog('❌ Invalid Solution Data', 'error');
        return;
    }
    
    try {
        Object.entries(solutionData).forEach(([pieceName, coords]) => {
            if (coords && Array.isArray(coords)) {
                const group = createPieceGroup(pieceName, coords);
                scene.add(group);
                pieceGroups[pieceName] = group;
            }
        });
        updateStats();
    } catch (error) {
        addLog(`Display Error: ${error.message}`, 'error');
    }
}

function updateSolutionNav() {
    const info = document.getElementById('solution-info');
    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');
    const playBtn = document.getElementById('play-all-btn');
    
    if (allSolutions.length === 0) {
        info.textContent = 'No Solutions';
        prevBtn.disabled = true;
        nextBtn.disabled = true;
        playBtn.disabled = true;
    } else {
        info.textContent = `Solution ${currentSolutionIndex + 1} / ${allSolutions.length}`;
        prevBtn.disabled = currentSolutionIndex === 0;
        nextBtn.disabled = currentSolutionIndex === allSolutions.length - 1;
        playBtn.disabled = false;
    }
}

function showPreviousSolution() {
    if (allSolutions.length === 0) return;
    
    if (currentSolutionIndex > 0) {
        currentSolutionIndex--;
        const solution = allSolutions[currentSolutionIndex];
        if (solution && solution.solution) {
            showSolution(solution.solution);
            updateSolutionNav();
            addLog(`Showing Solution #${currentSolutionIndex + 1}`, 'info');
        }
    }
}

function showNextSolution() {
    if (allSolutions.length === 0) return;
    
    if (currentSolutionIndex < allSolutions.length - 1) {
        currentSolutionIndex++;
        const solution = allSolutions[currentSolutionIndex];
        if (solution && solution.solution) {
            showSolution(solution.solution);
            updateSolutionNav();
            addLog(`Showing Solution #${currentSolutionIndex + 1}`, 'info');
        }
    }
}

function playAllSolutions() {
    if (allSolutions.length === 0) return;
    
    if (autoPlayInterval) {
        clearInterval(autoPlayInterval);
        autoPlayInterval = null;
        document.getElementById('play-all-btn').textContent = '🎬 Auto Play';
        addLog('Auto Play Stopped', 'info');
        return;
    }
    
    document.getElementById('play-all-btn').textContent = '⏹️ Stop';
    addLog('Starting Auto Play...', 'info');
    
    autoPlayInterval = setInterval(() => {
        if (allSolutions.length === 0) {
            clearInterval(autoPlayInterval);
            autoPlayInterval = null;
            document.getElementById('play-all-btn').textContent = '🎬 Auto Play';
            return;
        }
        
        currentSolutionIndex = (currentSolutionIndex + 1) % allSolutions.length;
        const solution = allSolutions[currentSolutionIndex];
        
        if (solution && solution.solution) {
            showSolution(solution.solution);
            updateSolutionNav();
        }
    }, 3000);
}

function updateAnimationSpeed() {
    const slider = document.getElementById('speed-slider');
    const label = document.getElementById('speed-value');
    
    animationSpeed = parseInt(slider.value);
    
    const speedLabels = {
        50: 'Very Fast',
        200: 'Fast', 
        500: 'Normal',
        1000: 'Slow',
        2000: 'Very Slow'
    };
    
    let closestSpeed = 500;
    let minDiff = Math.abs(animationSpeed - 500);
    
    for (let [speed, label_text] of Object.entries(speedLabels)) {
        const diff = Math.abs(animationSpeed - parseInt(speed));
        if (diff < minDiff) {
            minDiff = diff;
            closestSpeed = speed;
        }
    }
    
    label.textContent = speedLabels[closestSpeed] || 'Custom';
}

// Initialization
function init() {
    addLog('Initializing Three.js Scene...', 'info');
    initThreeJS();
    
    addLog('Generating UI Elements...', 'info');
    updatePieceStatus();
    updateStats();
    updateSolutionNav();
    
    addLog('System Ready!', 'success');
}

window.addEventListener('load', init);