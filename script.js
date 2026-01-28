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

// Piece Data
const piecesData = {
    "Pink":   { coords: [[0,0,0], [0,1,0], [0,2,0], [1,0,0]], color: 0xff69b4 },
    "Green":  { coords: [[0,0,0], [0,1,0], [1,1,0], [1,2,0]], color: 0x32cd32 },
    "Orange": { coords: [[0,0,0], [0,0,1], [0,1,0], [1,0,0]], color: 0xff8c00 },
    "Red":    { coords: [[0,0,0], [0,1,0], [0,2,0], [1,1,0]], color: 0xff0000 },
    "Yellow": { coords: [[0,0,0], [0,1,0], [1,0,0]], color: 0xffff00 },
    "Purple": { coords: [[0,0,0], [0,0,1], [0,1,0], [1,1,0]], color: 0x9932cc },
    "Blue":   { coords: [[0,0,0], [1,0,0], [1,0,1], [0,1,0]], color: 0x0066ff }
};

// Helper: Fisher-Yates Shuffle
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

// Heuristic Solver Class
class AdvancedSolver {
    constructor() {
        this.targetSize = [3, 3, 3];
        this.occupiedSpace = new Set();
        this.solution = {};
        this.attempts = 0;
        this.backtracks = 0;
        this.maxAttempts = 50000; // 恢復成合理的數字，因為現在算法變聰明了
        this.allOrientations = {};
        this.solving = false;
        this.onStep = null;
        this.startTime = 0;
    }

    // ... (generateOrientations, getAllOrientations, rotate..., normalize 維持不變) ...
    // 請保留原本的這些旋轉相關函數
    
    async generateOrientations() {
        for (let [name, data] of Object.entries(piecesData)) {
            this.allOrientations[name] = this.getAllOrientations(data.coords);
            await this.sleep(5);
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

    rotateX90(coords) { return coords.map(([x, y, z]) => [x, -z, y]); }
    rotateY90(coords) { return coords.map(([x, y, z]) => [z, y, -x]); }
    rotateZ90(coords) { return coords.map(([x, y, z]) => [-y, x, z]); }

    normalize(coords) {
        if (coords.length === 0) return [];
        const minX = Math.min(...coords.map(c => c[0]));
        const minY = Math.min(...coords.map(c => c[1]));
        const minZ = Math.min(...coords.map(c => c[2]));
        return coords.map(([x, y, z]) => [x - minX, y - minY, z - minZ])
                    .sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    }

    // ========== 核心改進區域 ==========

    // 原本的分數計算 (維持，用來決定嘗試順序)
    calculatePositionScore(pos) {
        const [x, y, z] = pos;
        let score = 0;
        
        // 優先填角落 (權重加高)
        const isCorner = [x, y, z].filter(coord => coord === 0 || coord === 2).length >= 2;
        if (isCorner) score += 5;
        
        // 填邊緣
        const edgeCount = [x, y, z].filter(coord => coord === 0 || coord === 2).length;
        score += edgeCount;
        
        // 喜歡靠著別人 (緊密性)
        let adjacentCount = 0;
        for (let [dx, dy, dz] of [[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]]) {
            const neighbor = `${x+dx},${y+dy},${z+dz}`;
            if (this.occupiedSpace.has(neighbor)) adjacentCount++;
        }
        score += adjacentCount * 2;
        
        return score;
    }

    // ★ 新增：檢查是否有孤立的小洞 (Connectivity Check)
    // 這是讓 AI 變聰明的關鍵。如果發現任何小於 3 格的獨立空間，就代表這條路死了。
    hasIsolatedSmallHoles() {
        const grid = new Set();
        // 1. 建立當前所有空格的集合
        for (let x=0; x<3; x++) {
            for (let y=0; y<3; y++) {
                for (let z=0; z<3; z++) {
                    const key = `${x},${y},${z}`;
                    if (!this.occupiedSpace.has(key)) {
                        grid.add(key);
                    }
                }
            }
        }

        if (grid.size === 0) return false; // 滿了，沒洞

        const visited = new Set();
        
        // 2. 對每個空格做 Flood Fill (連通性檢查)
        for (let cell of grid) {
            if (visited.has(cell)) continue;

            // 開始一個新的區域搜索
            let regionSize = 0;
            const stack = [cell];
            visited.add(cell);

            while (stack.length > 0) {
                const current = stack.pop();
                regionSize++;
                const [cx, cy, cz] = current.split(',').map(Number);

                // 檢查六個方向的鄰居
                const neighbors = [
                    [1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]
                ];

                for (let [dx, dy, dz] of neighbors) {
                    const nx = cx + dx, ny = cy + dy, nz = cz + dz;
                    const nKey = `${nx},${ny},${nz}`;
                    // 如果鄰居是空格且沒走過
                    if (grid.has(nKey) && !visited.has(nKey)) {
                        visited.add(nKey);
                        stack.push(nKey);
                    }
                }
            }

            // ★ 判斷：Soma Cube 最小的方塊是 3 格。
            // 如果這個區域小於 3 格，那是絕對填不滿的死路！
            if (regionSize < 3 && regionSize > 0) {
                return true; // 發現孤立小洞，回傳 True (代表此路不通)
            }
        }
        return false; // 通過檢查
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
            if (fx < 0 || fx >= 3 || fy < 0 || fy >= 3 || fz < 0 || fz >= 3) return false;
            if (this.occupiedSpace.has(`${fx},${fy},${fz}`)) return false;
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
        if (this.onStep) await this.onStep('place', pieceName, finalCoords);
    }

    async removePiece(pieceName) {
        if (this.solution[pieceName]) {
            for (let coord of this.solution[pieceName]) {
                this.occupiedSpace.delete(`${coord[0]},${coord[1]},${coord[2]}`);
            }
            delete this.solution[pieceName];
            if (this.onStep) await this.onStep('remove', pieceName);
        }
    }

    async solve(pieceOrder = null) {
        this.solving = true;
        this.attempts = 0;
        this.backtracks = 0;
        this.startTime = Date.now();
        this.occupiedSpace.clear();
        this.solution = {};

        if (!pieceOrder) pieceOrder = Object.keys(piecesData);
        
        const success = await this.backtrackSolve(pieceOrder);
        this.solving = false;
        return success;
    }

    async backtrackSolve(remainingPieces) {
        if (!this.solving) return false;

        this.attempts++;
        if (this.attempts > this.maxAttempts) return false;

        // UI 更新頻率 (保持適當，讓視覺流暢)
        if (this.onStep && this.attempts % 10 === 0) {
            await this.onStep('progress', null, null, {
                attempts: this.attempts,
                backtracks: this.backtracks,
                placed: Object.keys(this.solution).length
            });
        }

        if (remainingPieces.length === 0) return this.occupiedSpace.size === 27;

        // 策略：不一定要找所有洞，找"最好"的洞來試
        const bestPositions = this.getBestEmptyPositions(2);
        if (bestPositions.length === 0) return false;

        const pieceName = remainingPieces[0];
        const remaining = remainingPieces.slice(1);

        if (this.onStep) await this.onStep('trying', pieceName);

        const pieceOrientations = this.allOrientations[pieceName];
        
        // 可選：加入一點隨機性來避免每次路徑一樣
        // pieceOrientations.sort(() => Math.random() - 0.5);

        const options = [];
        for (let i = 0; i < pieceOrientations.length; i++) {
            const coords = pieceOrientations[i];
            for (let targetPos of bestPositions) {
                if (coords.length > 0) {
                    const firstCube = coords[0];
                    const offset = [targetPos[0]-firstCube[0], targetPos[1]-firstCube[1], targetPos[2]-firstCube[2]];
                    
                    if (this.canPlacePiece(coords, offset)) {
                        let quality = 0;
                        for (let [x, y, z] of coords) {
                            quality += this.calculatePositionScore([x+offset[0], y+offset[1], z+offset[2]]);
                        }
                        options.push({ quality, coords, offset });
                    }
                }
            }
        }

        // 排序：先嘗試分數高的位置
        options.sort((a, b) => b.quality - a.quality);
        
        for (let option of options.slice(0, 5)) {
            // 1. 嘗試放置
            await this.placePiece(pieceName, option.coords, option.offset);
            
            // ★ 2. 關鍵改進：放置後立刻檢查有沒有產生"孤立死路"
            // 如果有孤立小洞，代表這一步是錯的，立刻回溯 (Pruning)
            if (this.hasIsolatedSmallHoles()) {
                // 死路，不需要繼續往下鑽了，直接拿起來
                await this.removePiece(pieceName);
                this.backtracks++;
                continue; // 試下一個位置
            }

            // 3. 如果通過檢查，繼續遞迴
            if (await this.backtrackSolve(remaining)) return true;
            
            // 4. 如果下面無解，拿起來 (回溯)
            await this.removePiece(pieceName);
            this.backtracks++;
        }

        return false;
    }

    sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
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
    scene.add(new THREE.AmbientLight(0x404040, 0.6));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    dirLight.position.set(10, 10, 5);
    dirLight.castShadow = true;
    scene.add(dirLight);
    scene.add(new THREE.GridHelper(6, 6, 0x444444, 0x222222));
    addPuzzleFrame();
    setupMouseControls();
    window.addEventListener('resize', onWindowResize);
    animate();
}

function addPuzzleFrame() {
    const frame = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(3, 3, 3)),
        new THREE.LineBasicMaterial({ color: 0x00ff88, linewidth: 2, transparent: true, opacity: 0.6 })
    );
    frame.position.set(1, 1, 1);
    scene.add(frame);
}

function setupMouseControls() {
    let isMouseDown = false, mouseX = 0, mouseY = 0;
    renderer.domElement.addEventListener('mousedown', (e) => { isMouseDown = true; mouseX = e.clientX; mouseY = e.clientY; });
    renderer.domElement.addEventListener('mousemove', (e) => {
        if (!isMouseDown) return;
        const deltaX = e.clientX - mouseX, deltaY = e.clientY - mouseY;
        const spherical = new THREE.Spherical().setFromVector3(camera.position);
        spherical.theta -= deltaX * 0.01;
        spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, spherical.phi + deltaY * 0.01));
        camera.position.setFromSpherical(spherical);
        camera.lookAt(1, 1, 1);
        mouseX = e.clientX; mouseY = e.clientY;
    });
    renderer.domElement.addEventListener('mouseup', () => { isMouseDown = false; });
    renderer.domElement.addEventListener('wheel', (e) => {
        camera.position.multiplyScalar(e.deltaY > 0 ? 1.1 : 0.9);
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

function createPieceGroup(pieceName, coords, temporary = false) {
    const group = new THREE.Group();
    const color = piecesData[pieceName].color;
    coords.forEach(([x, y, z]) => {
        const cube = new THREE.Mesh(
            new THREE.BoxGeometry(0.9, 0.9, 0.9),
            new THREE.MeshLambertMaterial({ color: color, transparent: true, opacity: temporary ? 0.5 : 0.9 })
        );
        cube.position.set(x, y, z);
        cube.castShadow = true;
        cube.add(new THREE.LineSegments(
            new THREE.EdgesGeometry(new THREE.BoxGeometry(0.9, 0.9, 0.9)),
            new THREE.LineBasicMaterial({ color: 0x000000 })
        ));
        group.add(cube);
    });
    return group;
}

// Animations
async function animatePlacePiece(pieceName, coords) {
    return new Promise((resolve) => {
        if (pieceGroups[pieceName]) scene.remove(pieceGroups[pieceName]);
        const group = createPieceGroup(pieceName, coords);
        group.position.y = 8;
        scene.add(group);
        pieceGroups[pieceName] = group;
        const startY = 8, targetY = 0, startTime = Date.now();
        function frame() {
            const progress = Math.min((Date.now() - startTime) / animationSpeed, 1);
            group.position.y = startY + (targetY - startY) * (1 - Math.pow(1 - progress, 3));
            if (progress < 1) requestAnimationFrame(frame); else resolve();
        }
        frame();
    });
}

async function animateRemovePiece(pieceName) {
    return new Promise((resolve) => {
        const group = pieceGroups[pieceName];
        if (!group) return resolve();
        const startY = group.position.y, targetY = 8, startTime = Date.now();
        function frame() {
            const progress = Math.min((Date.now() - startTime) / (animationSpeed / 2), 1);
            group.position.y = startY + (targetY - startY) * Math.pow(progress, 2);
            group.children.forEach(c => c.material.opacity = 1 - progress);
            if (progress < 1) requestAnimationFrame(frame);
            else { scene.remove(group); delete pieceGroups[pieceName]; resolve(); }
        }
        frame();
    });
}

// UI & Logic
function addLog(msg, type = 'info') {
    const p = document.getElementById('log-panel');
    const div = document.createElement('div');
    div.className = `log-entry log-${type}`;
    div.textContent = `${new Date().toLocaleTimeString('en-US', {hour12: false})}: ${msg}`;
    p.appendChild(div);
    p.scrollTop = p.scrollHeight;
    while (p.children.length > 50) p.removeChild(p.firstChild);
}

function updateStats() {
    document.getElementById('placed-pieces').textContent = Object.keys(pieceGroups).length;
    document.getElementById('solutions-found').textContent = allSolutions.length;
    document.getElementById('current-piece').textContent = solver?.currentTrying || 'None';
}

function updateSolverStatus(status, att = 0, bt = 0, t = 0) {
    document.getElementById('solver-status').textContent = status;
    document.getElementById('attempts-count').textContent = att.toLocaleString();
    document.getElementById('backtrack-count').textContent = bt.toLocaleString();
    document.getElementById('solve-time').textContent = `${t}ms`;
}

function updateProgress(val) { document.getElementById('progress-fill').style.width = `${val}%`; }

function updatePieceStatus() {
    const c = document.getElementById('piece-status');
    c.innerHTML = '';
    Object.keys(piecesData).forEach(name => {
        const d = document.createElement('div');
        d.className = 'piece-item ' + (solver?.solution[name] ? 'placed' : (solver?.currentTrying === name ? 'trying' : ''));
        const dot = document.createElement('div');
        dot.className = 'color-dot';
        dot.style.backgroundColor = '#' + piecesData[name].color.toString(16).padStart(6, '0');
        const span = document.createElement('span');
        span.textContent = name;
        d.appendChild(dot); d.appendChild(span);
        c.appendChild(d);
    });
}

// --- CORE FUNCTIONS UPDATED FOR RANDOMNESS ---

async function startSolving() {
    if (solverWorking) return;
    solverWorking = true;
    document.getElementById('solve-btn').disabled = true;
    document.getElementById('solve-btn').classList.add('solving');
    document.getElementById('stop-btn').disabled = false;
    
    clearPuzzle();
    addLog('Initializing...', 'info');
    
    try {
        solver = new AdvancedSolver();
        solver.onStep = async (action, name, coords, stats) => {
            if (!solverWorking) return;
            if (action === 'place') { await animatePlacePiece(name, coords); addLog(`Placed ${name}`, 'success'); }
            if (action === 'remove') { await animateRemovePiece(name); addLog(`Backtracking ${name}`, 'warning'); }
            if (action === 'trying') { solver.currentTrying = name; addLog(`Trying ${name}...`, 'info'); }
            if (action === 'progress' && stats) {
                updateSolverStatus('Solving...', stats.attempts, stats.backtracks, Date.now() - solver.startTime);
                updateProgress((stats.placed / 7) * 100);
            }
            updatePieceStatus(); updateStats();
        };
        
        await solver.generateOrientations();

        // RANDOMIZATION HERE: Shuffle the piece order
        let randomOrder = shuffleArray(Object.keys(piecesData));
        addLog(`Randomized Order: ${randomOrder.join(', ')}`, 'info');

        addLog('Starting Solver...', 'info');
        const success = await solver.solve(randomOrder);
        
        if (success && solverWorking) {
            addLog('✅ Solution Found!', 'success');
            updateProgress(100);
            saveSolution(); // Save to library
            document.getElementById('solve-btn').classList.remove('solving');
            document.getElementById('solve-btn').classList.add('success');
        } else if (solverWorking) {
            addLog('❌ No Solution Found (Try again)', 'error');
        }
    } catch (e) {
        console.error(e); addLog(`Error: ${e.message}`, 'error');
    } finally {
        solverWorking = false;
        document.getElementById('solve-btn').disabled = false;
        document.getElementById('stop-btn').disabled = true;
        setTimeout(() => document.getElementById('solve-btn').classList.remove('solving', 'success'), 3000);
    }
}

// Logic to check and save solution
function saveSolution() {
    // Create a unique key based on the geometry of the solution
    // We sort the coordinates of each piece to ensure standard format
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
        addLog(`Solution Saved to Library (#${allSolutions.length})`, 'success');
    } else {
        addLog('⚠️ Duplicate Solution (Not Saved)', 'warning');
        // If duplicate, verify we point to the existing one for nav
        const existingIndex = allSolutions.findIndex(sol => sol.key === solutionKey);
        if (existingIndex !== -1) currentSolutionIndex = existingIndex;
    }
    updateSolutionNav();
}

function stopSolving() {
    if (solver) solver.solving = false;
    solverWorking = false;
    addLog('Stopped by User', 'warning');
    updateSolverStatus('Stopped');
}

function clearPuzzle() {
    Object.values(pieceGroups).forEach(g => scene.remove(g));
    pieceGroups = {};
    updateStats(); updatePieceStatus(); updateProgress(0);
    addLog('Puzzle Cleared', 'info');
}

async function findAllSolutions() {
    if (solverWorking) return;
    solverWorking = true;
    allSolutions = []; // Reset library
    currentSolutionIndex = 0;
    
    addLog('Searching for Multiple Solutions...', 'info');
    
    const maxSolutions = 5;
    const maxAttempts = 15;
    
    for (let attempt = 0; attempt < maxAttempts && allSolutions.length < maxSolutions; attempt++) {
        if (!solverWorking) break;
        
        addLog(`Attempt ${attempt + 1}`, 'info');
        clearPuzzle();
        
        solver = new AdvancedSolver();
        // Silent mode (no animation for speed) or minimal animation
        solver.onStep = async (action, name, coords) => {
            if (action === 'place') await animatePlacePiece(name, coords);
            if (action === 'remove') await animateRemovePiece(name);
            updateStats();
        };
        
        await solver.generateOrientations();
        
        // Randomize order every time
        let randomOrder = shuffleArray(Object.keys(piecesData));
        const success = await solver.solve(randomOrder);
        
        if (success) saveSolution(); // Reuse the save logic
    }
    
    solverWorking = false;
    addLog(`Finished. Found ${allSolutions.length} solutions.`, 'success');
    if (allSolutions.length > 0) {
        showSolution(allSolutions[0].solution);
    }
}

function showSolution(data) {
    clearPuzzle();
    if (!data) return;
    Object.entries(data).forEach(([name, coords]) => {
        const g = createPieceGroup(name, coords);
        scene.add(g);
        pieceGroups[name] = g;
    });
    updateStats();
}

function updateSolutionNav() {
    const info = document.getElementById('solution-info');
    const prev = document.getElementById('prev-btn');
    const next = document.getElementById('next-btn');
    const play = document.getElementById('play-all-btn');
    
    if (allSolutions.length === 0) {
        info.textContent = 'No Solutions';
        prev.disabled = next.disabled = play.disabled = true;
    } else {
        info.textContent = `${currentSolutionIndex + 1} / ${allSolutions.length}`;
        prev.disabled = currentSolutionIndex === 0;
        next.disabled = currentSolutionIndex === allSolutions.length - 1;
        play.disabled = false;
    }
}

function showPreviousSolution() {
    if (currentSolutionIndex > 0) {
        currentSolutionIndex--;
        showSolution(allSolutions[currentSolutionIndex].solution);
        updateSolutionNav();
    }
}

function showNextSolution() {
    if (currentSolutionIndex < allSolutions.length - 1) {
        currentSolutionIndex++;
        showSolution(allSolutions[currentSolutionIndex].solution);
        updateSolutionNav();
    }
}

function playAllSolutions() {
    if (allSolutions.length === 0) return;
    if (autoPlayInterval) {
        clearInterval(autoPlayInterval);
        autoPlayInterval = null;
        document.getElementById('play-all-btn').textContent = '🎬 Auto Play';
        return;
    }
    document.getElementById('play-all-btn').textContent = '⏹️ Stop';
    autoPlayInterval = setInterval(() => {
        currentSolutionIndex = (currentSolutionIndex + 1) % allSolutions.length;
        showSolution(allSolutions[currentSolutionIndex].solution);
        updateSolutionNav();
    }, 3000);
}

function updateAnimationSpeed() {
    animationSpeed = parseInt(document.getElementById('speed-slider').value);
    const val = animationSpeed;
    const txt = val < 200 ? 'Very Fast' : (val < 400 ? 'Fast' : (val < 800 ? 'Normal' : 'Slow'));
    document.getElementById('speed-value').textContent = txt;
}

function init() {
    addLog('Initializing 3D Scene...', 'info');
    initThreeJS();
    updatePieceStatus(); updateStats(); updateSolutionNav();
    addLog('System Ready', 'success');
}

window.addEventListener('load', init);