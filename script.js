// ============================================
// ANT COLONY - DIRECTIONAL CONTROL
// Ant moves continuously in the direction you set
// ============================================

const canvas = document.getElementById('antCanvas');
const ctx = canvas.getContext('2d');
const controlIndicator = document.getElementById('controlIndicator');

// Configuration
const CONFIG = {
    NEST: { x: 450, y: 300 },
    WIDTH: 900,
    HEIGHT: 600,
    ANT_SPEED: 3.0,
    PHEROMONE_DECAY: 0.97,
    PHEROMONE_DEPOSIT: 7,
    FOOD_COLLECT_RADIUS: 15,
    NEST_RETURN_RADIUS: 22,
    PERCEPTION_RADIUS: 90
};

// Game state
let ant = null;
let foodSources = [];
let pheromones = [];
let foodCollected = 0;
let simulationRunning = true;
let animationId = null;

// Directional control - ant keeps moving in last set direction
let currentDirection = { x: 0, y: 0 };  // Current movement direction
let playerControlActive = false;
let lastDirectionSet = null;

// Initial food locations
const INITIAL_FOOD = [
    { x: 720, y: 100, amount: 100, maxAmount: 100 },
    { x: 180, y: 480, amount: 100, maxAmount: 100 },
    { x: 680, y: 520, amount: 80, maxAmount: 80 },
    { x: 280, y: 160, amount: 70, maxAmount: 70 },
    { x: 550, y: 80, amount: 60, maxAmount: 60 }
];

// ============================================
// ANT CLASS
// ============================================
class Ant {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.hasFood = false;
        this.angle = Math.random() * Math.PI * 2;
        this.antennaeAngle = 0;
        this.movementDirection = { x: 0, y: 0 }; // Persistent direction
    }

    update() {
        if (playerControlActive && (currentDirection.x !== 0 || currentDirection.y !== 0)) {
            // Manual mode: move in the set direction
            this.x += currentDirection.x * CONFIG.ANT_SPEED;
            this.y += currentDirection.y * CONFIG.ANT_SPEED;
            
            // Update angle for visual (ant faces direction of movement)
            if (currentDirection.x !== 0 || currentDirection.y !== 0) {
                this.angle = Math.atan2(currentDirection.y, currentDirection.x);
            }
        } else {
            // AI mode: automatic foraging
            this.handleAIControl();
        }
        
        this.applyBoundaries();
        this.antennaeAngle = Date.now() * 0.008;
    }

    handleAIControl() {
        let targetAngle = null;
        
        if (this.hasFood) {
            // Return to nest
            const strongestPheromone = this.findStrongestPheromone('nest');
            if (strongestPheromone) {
                targetAngle = Math.atan2(strongestPheromone.y - this.y, strongestPheromone.x - this.x);
            } else {
                targetAngle = Math.atan2(CONFIG.NEST.y - this.y, CONFIG.NEST.x - this.x);
            }
        } else {
            // Search for food
            const strongestPheromone = this.findStrongestPheromone('food');
            if (strongestPheromone) {
                targetAngle = Math.atan2(strongestPheromone.y - this.y, strongestPheromone.x - this.x);
            }
        }
        
        if (targetAngle !== null) {
            let angleDiff = targetAngle - this.angle;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            this.angle += angleDiff * 0.1;
        } else {
            this.angle += (Math.random() - 0.5) * 0.5;
        }
        
        this.x += Math.cos(this.angle) * 2.2;
        this.y += Math.sin(this.angle) * 2.2;
        
        // Update movement direction for visual
        currentDirection.x = Math.cos(this.angle);
        currentDirection.y = Math.sin(this.angle);
    }

    findStrongestPheromone(type) {
        let strongest = null;
        let maxStrength = 0;
        const searchType = type === 'food' ? 'food' : 'nest';
        
        for (const p of pheromones) {
            if (p.type !== searchType) continue;
            const dist = Math.hypot(this.x - p.x, this.y - p.y);
            if (dist < CONFIG.PERCEPTION_RADIUS && p.strength > maxStrength) {
                maxStrength = p.strength;
                strongest = p;
            }
        }
        return strongest;
    }

    applyBoundaries() {
        this.x = Math.max(8, Math.min(CONFIG.WIDTH - 8, this.x));
        this.y = Math.max(8, Math.min(CONFIG.HEIGHT - 8, this.y));
    }

    leavePheromone() {
        const type = this.hasFood ? 'nest' : 'food';
        pheromones.push({
            x: this.x,
            y: this.y,
            strength: CONFIG.PHEROMONE_DEPOSIT,
            type: type
        });
    }

    checkFoodCollection() {
        if (this.hasFood) return;
        
        for (let i = 0; i < foodSources.length; i++) {
            const food = foodSources[i];
            const dist = Math.hypot(this.x - food.x, this.y - food.y);
            
            if (dist < CONFIG.FOOD_COLLECT_RADIUS && food.amount > 0) {
                this.hasFood = true;
                food.amount -= 5;
                if (food.amount <= 0) {
                    foodSources.splice(i, 1);
                }
                updateCarryingStatus(true);
                break;
            }
        }
    }

    checkNestReturn() {
        if (!this.hasFood) return;
        
        const distToNest = Math.hypot(this.x - CONFIG.NEST.x, this.y - CONFIG.NEST.y);
        if (distToNest < CONFIG.NEST_RETURN_RADIUS) {
            this.hasFood = false;
            foodCollected++;
            updateCarryingStatus(false);
            updateStats();
        }
    }
}

// ============================================
// INITIALIZATION
// ============================================
function initSimulation() {
    ant = new Ant(CONFIG.NEST.x, CONFIG.NEST.y);
    foodSources = INITIAL_FOOD.map((f, i) => ({ 
        x: f.x, y: f.y, amount: f.amount, maxAmount: f.maxAmount, id: i 
    }));
    pheromones = [];
    foodCollected = 0;
    playerControlActive = false;
    currentDirection = { x: 0, y: 0 };
    lastDirectionSet = null;
    
    updateStats();
    updateCarryingStatus(false);
    updateControlIndicator();
}

function updateCarryingStatus(hasFood) {
    const statusEl = document.getElementById('carryingStatus');
    if (statusEl) {
        statusEl.textContent = hasFood ? '🍎 Carrying Food' : 'Empty';
        statusEl.style.color = hasFood ? '#fb923c' : '#94a3b8';
    }
}

function updateStats() {
    document.getElementById('foodCount').textContent = foodCollected;
    const totalFoodRemaining = foodSources.reduce((sum, f) => sum + f.amount, 0);
    document.getElementById('foodRemaining').textContent = totalFoodRemaining;
    document.getElementById('antStatus').textContent = playerControlActive ? 'Manual 🎮' : 'AI Mode 🤖';
}

function updateControlIndicator() {
    if (controlIndicator) {
        if (playerControlActive) {
            controlIndicator.innerHTML = '<span>🎮 MANUAL MODE - Ant keeps moving in your chosen direction!</span>';
            controlIndicator.style.borderLeftColor = '#fb923c';
        } else {
            controlIndicator.innerHTML = '<span>🤖 AI MODE - Ant moves automatically. Press arrow keys to set direction!</span>';
            controlIndicator.style.borderLeftColor = '#4ade80';
        }
    }
}

// ============================================
// SIMULATION UPDATE
// ============================================
function updateSimulation() {
    if (!simulationRunning) return;
    
    ant.update();
    ant.leavePheromone();
    ant.checkFoodCollection();
    ant.checkNestReturn();
    
    // Decay pheromones
    for (let i = 0; i < pheromones.length; i++) {
        pheromones[i].strength *= CONFIG.PHEROMONE_DECAY;
        if (pheromones[i].strength < 0.2) {
            pheromones.splice(i, 1);
            i--;
        }
    }
    
    updateStats();
    draw();
}

// ============================================
// RENDERING
// ============================================
function draw() {
    ctx.clearRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
    drawGround();
    drawPheromones();
    drawFoodSources();
    drawNest();
    drawAnt();
}

function drawGround() {
    const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.HEIGHT);
    grad.addColorStop(0, '#065f46');
    grad.addColorStop(1, '#047857');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);
    
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 0.5;
    for (let i = 0; i < CONFIG.WIDTH; i += 50) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, CONFIG.HEIGHT);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(CONFIG.WIDTH, i);
        ctx.stroke();
    }
}

function drawPheromones() {
    for (const p of pheromones) {
        const color = p.type === 'food' ? '#ef4444' : '#3b82f6';
        ctx.fillStyle = `${color}${Math.floor(40 + p.strength * 15)}`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawFoodSources() {
    for (const food of foodSources) {
        const percent = food.amount / food.maxAmount;
        const radius = 14 + (1 - percent) * 6;
        
        ctx.shadowBlur = 8;
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(food.x, food.y, radius + 2, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc(food.x, food.y, radius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(food.x, food.y, radius - 4, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 16px Arial';
        ctx.fillText('🍎', food.x - 8, food.y + 6);
        
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 10px Arial';
        ctx.fillText(`${Math.floor(food.amount)}%`, food.x - 14, food.y - 12);
        
        ctx.shadowBlur = 0;
    }
}

function drawNest() {
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(0,0,0,0.3)';
    
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(CONFIG.NEST.x, CONFIG.NEST.y, 26, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(CONFIG.NEST.x, CONFIG.NEST.y, 20, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#5e2e0f';
    ctx.beginPath();
    ctx.arc(CONFIG.NEST.x, CONFIG.NEST.y, 14, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = '#fcd34d';
    ctx.font = 'bold 20px Arial';
    ctx.fillText('🏠', CONFIG.NEST.x - 12, CONFIG.NEST.y + 9);
    
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 11px Arial';
    ctx.fillText('NEST', CONFIG.NEST.x - 22, CONFIG.NEST.y - 18);
    
    ctx.shadowBlur = 0;
}

function drawAnt() {
    if (!ant) return;
    
    ctx.shadowBlur = 5;
    ctx.shadowColor = 'rgba(0,0,0,0.2)';
    
    // Ant body
    ctx.fillStyle = ant.hasFood ? '#fb923c' : '#4ade80';
    ctx.beginPath();
    ctx.ellipse(ant.x, ant.y, 7, 5.5, ant.angle, 0, Math.PI * 2);
    ctx.fill();
    
    // Direction indicator ring
    ctx.strokeStyle = playerControlActive ? '#fb923c' : '#22c55e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ant.x, ant.y, 9, 0, Math.PI * 2);
    ctx.stroke();
    
    // Eyes
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(ant.x - 3.5, ant.y - 2, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ant.x + 3.5, ant.y - 2, 1.5, 0, Math.PI * 2);
    ctx.fill();
    
    // Eye shine
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ant.x - 4, ant.y - 2.5, 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ant.x + 3, ant.y - 2.5, 0.6, 0, Math.PI * 2);
    ctx.fill();
    
    // Antennae
    ctx.beginPath();
    ctx.moveTo(ant.x - 5, ant.y - 4);
    ctx.lineTo(ant.x - 12 + Math.sin(ant.antennaeAngle) * 3, ant.y - 12);
    ctx.lineTo(ant.x - 6, ant.y - 6);
    ctx.fillStyle = '#475569';
    ctx.fill();
    
    ctx.beginPath();
    ctx.moveTo(ant.x + 5, ant.y - 4);
    ctx.lineTo(ant.x + 12 + Math.cos(ant.antennaeAngle) * 3, ant.y - 12);
    ctx.lineTo(ant.x + 6, ant.y - 6);
    ctx.fill();
    
    // Food indicator
    if (ant.hasFood) {
        ctx.fillStyle = '#facc15';
        ctx.font = '14px Arial';
        ctx.fillText('🍎', ant.x + 9, ant.y - 8);
    }
    
    // Label
    ctx.fillStyle = playerControlActive ? '#fb923c' : '#4ade80';
    ctx.font = 'bold 10px Arial';
    ctx.fillText(playerControlActive ? 'YOU' : 'ANT', ant.x - 12, ant.y - 13);
    
    // Direction arrow (shows where ant is moving)
    if (playerControlActive && (currentDirection.x !== 0 || currentDirection.y !== 0)) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        const arrowX = ant.x + currentDirection.x * 14;
        const arrowY = ant.y + currentDirection.y * 14;
        ctx.moveTo(arrowX, arrowY);
        ctx.lineTo(arrowX - currentDirection.x * 6 + currentDirection.y * 4, arrowY - currentDirection.y * 6 - currentDirection.x * 4);
        ctx.lineTo(arrowX - currentDirection.x * 6 - currentDirection.y * 4, arrowY - currentDirection.y * 6 + currentDirection.x * 4);
        ctx.fill();
    }
    
    ctx.shadowBlur = 0;
}

// ============================================
// CONTROLS - Set direction, ant keeps moving
// ============================================
function setupKeyboardControls() {
    window.addEventListener('keydown', (e) => {
        const key = e.key;
        if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
            e.preventDefault();
            
            // Activate manual mode
            if (!playerControlActive) {
                playerControlActive = true;
                updateControlIndicator();
                updateStats();
            }
            
            // SET the direction (NOT just temporary movement)
            switch(key) {
                case 'ArrowUp':
                    currentDirection = { x: 0, y: -1 };
                    ant.angle = -Math.PI / 2;
                    break;
                case 'ArrowDown':
                    currentDirection = { x: 0, y: 1 };
                    ant.angle = Math.PI / 2;
                    break;
                case 'ArrowLeft':
                    currentDirection = { x: -1, y: 0 };
                    ant.angle = Math.PI;
                    break;
                case 'ArrowRight':
                    currentDirection = { x: 1, y: 0 };
                    ant.angle = 0;
                    break;
            }
            lastDirectionSet = Date.now();
        }
    });
}

function setupTouchControls() {
    const touchUp = document.getElementById('touchUp');
    const touchDown = document.getElementById('touchDown');
    const touchLeft = document.getElementById('touchLeft');
    const touchRight = document.getElementById('touchRight');
    
    const setDirection = (dirX, dirY, angle) => {
        if (!playerControlActive) {
            playerControlActive = true;
            updateControlIndicator();
            updateStats();
        }
        currentDirection = { x: dirX, y: dirY };
        ant.angle = angle;
        lastDirectionSet = Date.now();
    };
    
    const addEvents = (btn, dirX, dirY, angle) => {
        if (!btn) return;
        btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            setDirection(dirX, dirY, angle);
        });
        btn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            setDirection(dirX, dirY, angle);
        });
    };
    
    addEvents(touchUp, 0, -1, -Math.PI / 2);
    addEvents(touchDown, 0, 1, Math.PI / 2);
    addEvents(touchLeft, -1, 0, Math.PI);
    addEvents(touchRight, 1, 0, 0);
    
    // Center button to return to AI mode
    const touchCenter = document.getElementById('touchCenter');
    if (touchCenter) {
        touchCenter.addEventListener('click', () => {
            playerControlActive = false;
            currentDirection = { x: 0, y: 0 };
            updateControlIndicator();
            updateStats();
        });
    }
}

function setupUIButtons() {
    document.getElementById('startBtn').onclick = () => { simulationRunning = true; };
    document.getElementById('pauseBtn').onclick = () => { simulationRunning = false; };
    document.getElementById('resetBtn').onclick = () => { initSimulation(); simulationRunning = true; };
}

function setupCanvasClicks() {
    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = CONFIG.WIDTH / rect.width;
        const scaleY = CONFIG.HEIGHT / rect.height;
        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;
        
        foodSources.push({
            x: x, y: y, amount: 100, maxAmount: 100, id: Date.now()
        });
        updateStats();
    });
}

// ============================================
// ANIMATION LOOP
// ============================================
function animate() {
    updateSimulation();
    animationId = requestAnimationFrame(animate);
}

// ============================================
// INITIALIZE
// ============================================
function init() {
    initSimulation();
    setupKeyboardControls();
    setupTouchControls();
    setupUIButtons();
    setupCanvasClicks();
    animate();
}

init();