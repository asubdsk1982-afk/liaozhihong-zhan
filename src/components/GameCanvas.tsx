import React, { useEffect, useRef, useState, useCallback } from 'react';
import { 
  CANVAS_WIDTH, 
  CANVAS_HEIGHT, 
  COLORS, 
  BATTERY_CONFIG, 
  LEVEL_CONFIG, 
  SCORES 
} from '../constants';
import { 
  GameState, 
  EntityType, 
  Missile, 
  Explosion, 
  City, 
  Battery, 
  PowerUp,
  Particle 
} from '../types';
import { soundService } from '../services/soundService';

interface GameCanvasProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
}

const GameCanvas: React.FC<GameCanvasProps> = ({ gameState, setGameState }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(null);
  const lastTimeRef = useRef<number>(0);

  // Helper to get closest available battery
  const getClosestBattery = (x: number): Battery | null => {
    const available = gameState.batteries.filter(b => !b.isDestroyed && b.ammo > 0);
    if (available.length === 0) return null;
    return available.reduce((prev, curr) => 
      Math.abs(curr.x - x) < Math.abs(prev.x - x) ? curr : prev
    );
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState.isGameOver || gameState.isWin || gameState.isPaused) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    let clientX, clientY;
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const targetX = (clientX - rect.left) * scaleX;
    const targetY = (clientY - rect.top) * scaleY;

    // Don't fire if clicking below the ground line (roughly)
    if (targetY > CANVAS_HEIGHT - 60) return;

    const battery = getClosestBattery(targetX);
    if (!battery) return;

    const newMissiles: Missile[] = [];
    const isMiddle = battery.position === 'middle';
    // Firepower power-up adds an extra bullet
    const baseShots = isMiddle ? 3 : 1;
    const shots = gameState.firepowerTimer > 0 ? baseShots + 1 : baseShots;
    const ammoUsed = Math.min(battery.ammo, shots);

    for (let i = 0; i < ammoUsed; i++) {
      const offsetX = isMiddle ? (i - Math.floor(shots/2)) * 20 : (i * 15);
      newMissiles.push({
        id: Math.random().toString(36).substr(2, 9),
        type: EntityType.PLAYER_MISSILE,
        x: battery.x,
        y: battery.y,
        startX: battery.x,
        startY: battery.y,
        targetX: targetX + offsetX,
        targetY: targetY,
        speed: 4 * gameState.fireRateMultiplier,
        progress: 0,
        trail: [],
        color: COLORS.PLAYER_TRAIL,
        batteryId: battery.id
      });
    }

    soundService.playLaunch();

    setGameState(prev => ({
      ...prev,
      missiles: [...prev.missiles, ...newMissiles],
      batteries: prev.batteries.map(b => 
        b.id === battery.id ? { ...b, ammo: b.ammo - ammoUsed } : b
      )
    }));
  };

  const update = useCallback((time: number) => {
    if (lastTimeRef.current === 0) {
      lastTimeRef.current = time;
    }
    const deltaTime = time - lastTimeRef.current;
    lastTimeRef.current = time;

    if (gameState.isPaused || gameState.isGameOver || gameState.isWin) {
      requestRef.current = requestAnimationFrame(update);
      return;
    }

    setGameState(prev => {
      let { 
        missiles, 
        explosions, 
        particles,
        cities, 
        batteries, 
        powerUps, 
        score, 
        enemyMissilesToSpawn, 
        spawnTimer,
        level,
        isGameOver,
        isWin,
        screenShake
      } = prev;

      const config = LEVEL_CONFIG(level);

      // 0. Update Screen Shake
      screenShake = Math.max(0, screenShake - deltaTime * 0.05);

      // 1. Spawn Enemy Missiles
      spawnTimer += deltaTime;
      const effectiveDelta = prev.slowTimer > 0 ? deltaTime * 0.4 : deltaTime;
      
      if (enemyMissilesToSpawn > 0 && spawnTimer >= config.spawnRate) {
        spawnTimer = 0;
        enemyMissilesToSpawn--;
        
        const startX = Math.random() * CANVAS_WIDTH;
        const targets = [...cities.filter(c => !c.isDestroyed), ...batteries.filter(b => !b.isDestroyed)];
        if (targets.length > 0) {
          const target = targets[Math.floor(Math.random() * targets.length)];
          missiles.push({
            id: Math.random().toString(36).substr(2, 9),
            type: EntityType.ENEMY_MISSILE,
            x: startX,
            y: 0,
            startX,
            startY: 0,
            targetX: target.x,
            targetY: target.y,
            speed: config.missileSpeed,
            progress: 0,
            trail: [],
            color: COLORS.ENEMY_TRAIL
          });
        }
      }

      // 2. Update Missiles
      const nextMissiles: Missile[] = [];
      missiles.forEach(m => {
        const dx = m.targetX - m.startX;
        const dy = m.targetY - m.startY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        
        // Apply slow motion to enemy missiles
        const speedScale = (m.type === EntityType.ENEMY_MISSILE && prev.slowTimer > 0) ? 0.4 : 1;
        const step = (m.speed * speedScale) / dist;
        m.progress += step;

        if (m.progress >= 1) {
          if (m.type === EntityType.PLAYER_MISSILE) {
            soundService.playExplosion();
            explosions.push({
              id: Math.random().toString(36).substr(2, 9),
              type: EntityType.EXPLOSION,
              x: m.targetX,
              y: m.targetY,
              radius: 0,
              maxRadius: 40 * prev.explosionRadiusMultiplier,
              growthRate: 1.5,
              isShrinking: false,
              color: COLORS.EXPLOSION
            });
            // Add particles for player explosion
            for(let i=0; i<15; i++) {
              particles.push({
                id: Math.random().toString(36).substr(2, 9),
                x: m.targetX,
                y: m.targetY,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                life: 1,
                maxLife: 0.5 + Math.random() * 0.5,
                color: COLORS.EXPLOSION,
                size: Math.random() * 2 + 1
              });
            }
          } else {
            // Enemy missile hit ground/target
            soundService.playExplosion();
            screenShake = 5; // Trigger shake
            explosions.push({
              id: Math.random().toString(36).substr(2, 9),
              type: EntityType.EXPLOSION,
              x: m.targetX,
              y: m.targetY,
              radius: 0,
              maxRadius: 30,
              growthRate: 1,
              isShrinking: false,
              color: '#ff0000'
            });
            // Add particles for enemy hit
            for(let i=0; i<10; i++) {
              particles.push({
                id: Math.random().toString(36).substr(2, 9),
                x: m.targetX,
                y: m.targetY,
                vx: (Math.random() - 0.5) * 3,
                vy: (Math.random() - 0.5) * 3,
                life: 1,
                maxLife: 0.4 + Math.random() * 0.4,
                color: '#ff0000',
                size: Math.random() * 3 + 1
              });
            }

            // Check damage to cities/batteries (Shield blocks damage)
            if (prev.shieldHits > 0) {
              shieldHits = Math.max(0, prev.shieldHits - 1);
            } else {
              cities = cities.map(c => {
                const dist = Math.sqrt((c.x - m.targetX)**2 + (c.y - m.targetY)**2);
                if (dist < 25) return { ...c, isDestroyed: true };
                return c;
              });
              batteries = batteries.map(b => {
                const dist = Math.sqrt((b.x - m.targetX)**2 + (b.y - m.targetY)**2);
                if (dist < 25) return { ...b, isDestroyed: true };
                return b;
              });
            }
          }
        } else {
          m.x = m.startX + dx * m.progress;
          m.y = m.startY + dy * m.progress;
          m.trail.push({ x: m.x, y: m.y });
          if (m.trail.length > 20) m.trail.shift();
          nextMissiles.push(m);
        }
      });

      // 3. Update Explosions
      const nextExplosions: Explosion[] = [];
      explosions.forEach(e => {
        if (!e.isShrinking) {
          e.radius += e.growthRate;
          if (e.radius >= e.maxRadius) e.isShrinking = true;
        } else {
          e.radius -= e.growthRate * 0.5;
        }
        if (e.radius > 0) nextExplosions.push(e);
      });

      // 3.5 Update Particles
      const nextParticles: Particle[] = [];
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= deltaTime / 1000;
        if (p.life > 0) nextParticles.push(p);
      });

      // Spawn Magic Particles from Batteries
      batteries.forEach(b => {
        if (!b.isDestroyed && Math.random() < 0.05) {
          nextParticles.push({
            id: Math.random().toString(36).substr(2, 9),
            x: b.x + (Math.random() - 0.5) * 40,
            y: b.y - 10,
            vx: (Math.random() - 0.5) * 0.5,
            vy: -Math.random() * 1.5,
            life: 0.8 + Math.random() * 0.5,
            maxLife: 1.5,
            color: b.position === 'middle' ? '#00d2ff' : '#00ff96',
            size: Math.random() * 2 + 1
          });
        }
      });

      // 4. Collision Detection (Explosion vs Enemy Missile)
      let finalMissiles: Missile[] = [];
      nextMissiles.forEach(m => {
        if (m.type === EntityType.ENEMY_MISSILE) {
          const hit = nextExplosions.find(e => {
            const dist = Math.sqrt((m.x - e.x)**2 + (m.y - e.y)**2);
            return dist < e.radius;
          });
          if (hit) {
            score += SCORES.MISSILE_DESTROYED;
            soundService.playExplosion();
            // Add particles for destruction
            for(let i=0; i<8; i++) {
              particles.push({
                id: Math.random().toString(36).substr(2, 9),
                x: m.x,
                y: m.y,
                vx: (Math.random() - 0.5) * 2,
                vy: (Math.random() - 0.5) * 2,
                life: 1,
                maxLife: 0.3 + Math.random() * 0.3,
                color: '#fff',
                size: Math.random() * 2 + 1
              });
            }
            // Chance for powerup
            if (Math.random() < 0.15) {
              const types: PowerUp['powerType'][] = ['speed', 'firepower', 'shield', 'nuke', 'ammo', 'slow'];
              const powerType = types[Math.floor(Math.random() * types.length)];
              powerUps.push({
                id: Math.random().toString(36).substr(2, 9),
                type: EntityType.POWER_UP,
                x: m.x,
                y: m.y,
                powerType,
                radius: 10,
                dy: 1
              });
            }
          } else {
            finalMissiles.push(m);
          }
        } else {
          finalMissiles.push(m);
        }
      });

      // 5. Update PowerUps and Collection
      const nextPowerUps: PowerUp[] = [];
      let shieldHits = prev.shieldHits;
      let firepowerTimer = Math.max(0, prev.firepowerTimer - deltaTime);
      let slowTimer = Math.max(0, prev.slowTimer - deltaTime);
      let fireRateMultiplier = prev.fireRateMultiplier;
      let explosionRadiusMultiplier = prev.explosionRadiusMultiplier;

      powerUps.forEach(p => {
        p.y += p.dy;
        
        const collected = nextExplosions.some(e => {
          const dist = Math.sqrt((p.x - e.x)**2 + (p.y - e.y)**2);
          return dist < e.radius + p.radius;
        });

        if (collected) {
          soundService.playPowerUp();
          switch(p.powerType) {
            case 'speed': fireRateMultiplier = Math.min(fireRateMultiplier + 0.2, 3); break;
            case 'firepower': firepowerTimer = 10000; break;
            case 'shield': shieldHits = 1; break;
            case 'slow': slowTimer = 5000; break;
            case 'ammo': 
              batteries = batteries.map(b => ({ ...b, ammo: Math.min(b.maxAmmo, b.ammo + 10) }));
              break;
            case 'nuke':
              // All-out Attack: All batteries fire then clear
              batteries.filter(b => !b.isDestroyed).forEach(b => {
                for(let i=0; i<5; i++) {
                  missiles.push({
                    id: Math.random().toString(36).substr(2, 9),
                    type: EntityType.PLAYER_MISSILE,
                    x: b.x,
                    y: b.y,
                    startX: b.x,
                    startY: b.y,
                    targetX: Math.random() * CANVAS_WIDTH,
                    targetY: Math.random() * (CANVAS_HEIGHT - 100),
                    speed: 8,
                    progress: 0,
                    trail: [],
                    color: '#00ffff'
                  });
                }
              });
              finalMissiles.forEach(m => {
                if (m.type === EntityType.ENEMY_MISSILE) {
                  explosions.push({
                    id: Math.random().toString(36).substr(2, 9),
                    type: EntityType.EXPLOSION,
                    x: m.x,
                    y: m.y,
                    radius: 0,
                    maxRadius: 40,
                    growthRate: 2,
                    isShrinking: false,
                    color: '#fff'
                  });
                  score += SCORES.MISSILE_DESTROYED;
                }
              });
              finalMissiles = finalMissiles.filter(m => m.type !== EntityType.ENEMY_MISSILE);
              break;
          }
        } else if (p.y < CANVAS_HEIGHT - 40) {
          nextPowerUps.push(p);
        }
      });

      // 6. Check Win/Loss
      if (batteries.every(b => b.isDestroyed)) {
        if (!prev.isGameOver) soundService.playGameOver();
        isGameOver = true;
      }
      if (cities.every(c => c.isDestroyed)) {
        if (!prev.isGameOver) soundService.playGameOver();
        isGameOver = true;
      }

      // 7. Level Complete check
      if (enemyMissilesToSpawn === 0 && finalMissiles.filter(m => m.type === EntityType.ENEMY_MISSILE).length === 0 && !isWin && !isGameOver) {
        if (level < 30) {
          const nextLevel = level + 1;
          const nextConfig = LEVEL_CONFIG(nextLevel);
          
          const remainingAmmo = batteries.reduce((sum, b) => sum + (b.isDestroyed ? 0 : b.ammo), 0);
          score += remainingAmmo * 5;

          return {
            ...prev,
            level: nextLevel,
            enemyMissilesToSpawn: nextConfig.missileCount,
            score,
            missiles: [],
            explosions: [],
            particles: [],
            powerUps: [],
            batteries: batteries.map(b => ({ ...b, ammo: b.maxAmmo })),
            spawnTimer: 0,
            fireRateMultiplier,
            explosionRadiusMultiplier,
            shieldHits: 0,
            firepowerTimer: 0,
            slowTimer: 0,
            screenShake: 0
          };
        } else {
          isWin = true;
        }
      }

      return {
        ...prev,
        missiles: finalMissiles,
        explosions: nextExplosions,
        particles: nextParticles,
        cities,
        batteries,
        powerUps: nextPowerUps,
        score,
        enemyMissilesToSpawn,
        spawnTimer,
        isGameOver,
        isWin,
        fireRateMultiplier,
        explosionRadiusMultiplier,
        shieldHits,
        firepowerTimer,
        slowTimer,
        screenShake
      };
    });

    requestRef.current = requestAnimationFrame(update);
  }, [gameState.isPaused, gameState.isGameOver, gameState.isWin, setGameState]);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(update);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [update]);

  // Drawing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Apply Screen Shake
    ctx.save();
    if (gameState.screenShake > 0) {
      const sx = (Math.random() - 0.5) * gameState.screenShake;
      const sy = (Math.random() - 0.5) * gameState.screenShake;
      ctx.translate(sx, sy);
    }

    // Galaxy Background
    const skyGradient = ctx.createRadialGradient(
      CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, 0,
      CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, CANVAS_WIDTH
    );
    skyGradient.addColorStop(0, '#050a20');
    skyGradient.addColorStop(0.5, '#020410');
    skyGradient.addColorStop(1, '#000000');
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Draw Nebula Clouds (Subtle)
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < 4; i++) {
      const x = (Math.sin(i * 15) * 0.5 + 0.5) * CANVAS_WIDTH;
      const y = (Math.cos(i * 15) * 0.5 + 0.5) * CANVAS_HEIGHT;
      const rad = 250 + i * 100;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(0, 100, 255, 0.06)' : 'rgba(100, 0, 255, 0.04)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }
    ctx.globalCompositeOperation = 'source-over';

    // Draw Stars
    ctx.fillStyle = '#fff';
    for(let i=0; i<150; i++) {
        const x = (Math.sin(i * 123.45) * 0.5 + 0.5) * CANVAS_WIDTH;
        const y = (Math.cos(i * 678.90) * 0.5 + 0.5) * (CANVAS_HEIGHT - 100);
        const size = Math.random() * 1.5 + 0.5;
        ctx.globalAlpha = 0.1 + Math.sin(Date.now() / 1000 + i) * 0.4;
        ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1.0;

    // Draw Ground
    ctx.fillStyle = '#050505';
    ctx.fillRect(0, CANVAS_HEIGHT - 40, CANVAS_WIDTH, 40);
    ctx.strokeStyle = '#00d2ff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, CANVAS_HEIGHT - 40);
    ctx.lineTo(CANVAS_WIDTH, CANVAS_HEIGHT - 40);
    ctx.stroke();

    // Draw Cities (Anime Style)
    gameState.cities.forEach(city => {
      if (city.isDestroyed) {
        ctx.fillStyle = '#1a1a1a';
        ctx.fillRect(city.x - 18, city.y - 8, 36, 8);
        ctx.fillStyle = '#222';
        ctx.fillRect(city.x - 10, city.y - 12, 20, 4);
      } else {
        // Main building
        ctx.fillStyle = '#0a1a2e';
        ctx.fillRect(city.x - 15, city.y - 35, 30, 35);
        // Roof
        ctx.fillStyle = '#06112e';
        ctx.beginPath();
        ctx.moveTo(city.x - 18, city.y - 35);
        ctx.lineTo(city.x + 18, city.y - 35);
        ctx.lineTo(city.x + 12, city.y - 42);
        ctx.lineTo(city.x - 12, city.y - 42);
        ctx.closePath();
        ctx.fill();
        
        // Windows (Glow)
        ctx.fillStyle = '#00d2ff';
        const time = Date.now() / 500;
        for(let row=0; row<3; row++) {
            for(let col=0; col<2; col++) {
                if (Math.sin(time + row + col) > -0.5) {
                    ctx.globalAlpha = 0.6 + Math.sin(time + row) * 0.4;
                    ctx.fillRect(city.x - 10 + col * 15, city.y - 30 + row * 10, 5, 5);
                }
            }
        }
        ctx.globalAlpha = 1.0;
        // Antenna
        ctx.strokeStyle = '#444';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(city.x, city.y - 42);
        ctx.lineTo(city.x, city.y - 50);
        ctx.stroke();
      }
    });

    // Draw Batteries and Decorative Towers
    const towers = [
        { x: 50, type: 'battery', id: 'bat-left' },
        { x: 225, type: 'tower' },
        { x: 400, type: 'battery', id: 'bat-middle' },
        { x: 575, type: 'tower' },
        { x: 750, type: 'battery', id: 'bat-right' }
    ];

    towers.forEach(t => {
      if (t.type === 'battery') {
        const b = gameState.batteries.find(bat => bat.id === t.id);
        if (!b) return;
        const isMain = b.position === 'middle';
        const size = isMain ? 30 : 20;

        if (b.isDestroyed) {
          ctx.fillStyle = '#111';
          ctx.beginPath();
          ctx.arc(b.x, b.y, size * 0.75, 0, Math.PI, true);
          ctx.fill();
        } else {
          // Magic/Energy Aura Effect
          const time = Date.now() / 1000;
          
          // Rotating Magic Circles (Hexagons)
          ctx.save();
          ctx.translate(b.x, b.y - size/2);
          ctx.rotate(time * (isMain ? 0.5 : -0.3));
          
          ctx.strokeStyle = isMain ? 'rgba(0, 210, 255, 0.4)' : 'rgba(0, 255, 150, 0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = (i * Math.PI) / 3;
            const r = size * 1.5 + Math.sin(time * 2) * 2;
            const px = Math.cos(angle) * r;
            const py = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          
          // Inner rotating runes/dots
          for (let i = 0; i < 3; i++) {
            const angle = (i * Math.PI * 2) / 3 + time * 2;
            const r = size * 1.2;
            ctx.fillStyle = isMain ? '#00d2ff' : '#00ff96';
            ctx.beginPath();
            ctx.arc(Math.cos(angle) * r, Math.sin(angle) * r, 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          // Magic Circle on Ground
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.scale(1, 0.3); // Flatten for perspective
          ctx.beginPath();
          ctx.arc(0, 0, size * 2.5, 0, Math.PI * 2);
          ctx.strokeStyle = isMain ? 'rgba(0, 210, 255, 0.2)' : 'rgba(0, 255, 150, 0.15)';
          ctx.lineWidth = 2;
          ctx.stroke();
          
          // Inner dashed circle
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, size * 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();

          // Pulsing Glow Base
          const pulse = Math.sin(time * 4) * 0.2 + 0.8;
          const glow = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, size * 2);
          glow.addColorStop(0, isMain ? `rgba(0, 210, 255, ${0.2 * pulse})` : `rgba(0, 255, 150, ${0.15 * pulse})`);
          glow.addColorStop(1, 'transparent');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(b.x, b.y, size * 2, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#0a1a2e';
          ctx.strokeStyle = isMain ? '#00d2ff' : '#00ff96';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(b.x, b.y, size, Math.PI, 0);
          ctx.fill();
          ctx.stroke();
          
          // Turret
          ctx.strokeStyle = isMain ? '#00d2ff' : '#00ff96';
          ctx.lineWidth = isMain ? 6 : 4;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y - (size/2));
          ctx.lineTo(b.x, b.y - size - 10);
          ctx.stroke();
          
          // Ammo count
          ctx.fillStyle = isMain ? '#00d2ff' : '#00ff96';
          ctx.font = `bold ${isMain ? 14 : 12}px "JetBrains Mono"`;
          ctx.textAlign = 'center';
          ctx.fillText(b.ammo.toString(), b.x, b.y + 15);
        }
      } else {
        // Decorative Tower
        ctx.fillStyle = '#050505';
        ctx.fillRect(t.x - 10, CANVAS_HEIGHT - 60, 20, 20);
        ctx.fillStyle = '#0a1a2e';
        ctx.fillRect(t.x - 5, CANVAS_HEIGHT - 80, 10, 20);
        ctx.fillStyle = '#00d2ff';
        ctx.globalAlpha = 0.5 + Math.sin(Date.now() / 200) * 0.5;
        ctx.fillRect(t.x - 2, CANVAS_HEIGHT - 82, 4, 4);
        ctx.globalAlpha = 1.0;
      }
    });

    // Draw Shield Effect (Harry Potter "Protego" Style)
    if (gameState.shieldHits > 0) {
      const time = Date.now() / 1000;
      ctx.save();
      
      // Create a shimmering gradient
      const shieldY = CANVAS_HEIGHT - 65;
      const gradient = ctx.createLinearGradient(0, shieldY - 20, 0, shieldY + 5);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
      gradient.addColorStop(0.5, 'rgba(135, 206, 250, 0.6)');
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.fillStyle = gradient;
      ctx.fillRect(0, shieldY - 20, CANVAS_WIDTH, 25);

      // Draw shimmering ripples
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 1.5;
      
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.globalAlpha = (0.3 + Math.sin(time * 2 + i) * 0.2) * (1 - i * 0.2);
        const offset = Math.sin(time * 3 + i) * 5;
        
        ctx.moveTo(0, shieldY + offset);
        for (let x = 0; x <= CANVAS_WIDTH; x += 20) {
          const wave = Math.sin(x * 0.02 + time * 5 + i) * 3;
          ctx.lineTo(x, shieldY + offset + wave);
        }
        ctx.stroke();
      }

      // Add "magical sparks" on the shield
      for (let i = 0; i < 10; i++) {
        const sparkX = (Math.sin(time + i * 123.45) * 0.5 + 0.5) * CANVAS_WIDTH;
        const sparkY = shieldY + Math.cos(time * 2 + i) * 10;
        const sparkSize = Math.random() * 2 + 1;
        
        ctx.fillStyle = '#fff';
        ctx.globalAlpha = Math.random() * 0.8;
        ctx.beginPath();
        ctx.arc(sparkX, sparkY, sparkSize, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      ctx.globalAlpha = 1.0;
    }

    // Draw Missiles
    gameState.missiles.forEach(m => {
      // Trail with gradient
      if (m.trail.length > 1) {
        const grad = ctx.createLinearGradient(m.startX, m.startY, m.x, m.y);
        grad.addColorStop(0, 'transparent');
        grad.addColorStop(1, m.color);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.startX, m.startY);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
      }

      // Missile Body
      const angle = Math.atan2(m.targetY - m.startY, m.targetX - m.startX);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(angle);
      
      if (m.type === EntityType.ENEMY_MISSILE) {
        // Enemy Missile Body (Larger)
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-10, -5);
        ctx.lineTo(-10, 5);
        ctx.closePath();
        ctx.fill();
        // Fins
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(-12, -8, 5, 16);
        // Tip (Warhead)
        ctx.fillStyle = '#ff0000';
        ctx.beginPath();
        ctx.arc(12, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        // Body details
        ctx.strokeStyle = '#ddd';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        // Player Missile
        ctx.fillStyle = '#44ff44';
        ctx.fillRect(-4, -2, 8, 4);
      }
      ctx.restore();
      
      // Target X
      if (m.type === EntityType.PLAYER_MISSILE) {
        ctx.strokeStyle = '#00d2ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(m.targetX - 5, m.targetY - 5);
        ctx.lineTo(m.targetX + 5, m.targetY + 5);
        ctx.moveTo(m.targetX + 5, m.targetY - 5);
        ctx.lineTo(m.targetX - 5, m.targetY + 5);
        ctx.stroke();
      }
    });

    // Draw Explosions
    gameState.explosions.forEach(e => {
      // Outer glow
      const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.radius);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.2, e.color);
      grad.addColorStop(1, 'transparent');
      
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();

      // Inner rings for "hit" effect
      if (!e.isShrinking) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius * 0.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    });

    // Draw Particles
    gameState.particles.forEach(p => {
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1.0;

    // Draw PowerUps
    gameState.powerUps.forEach(p => {
      const colors = {
        speed: '#00ffff',
        firepower: '#ff00ff',
        shield: '#87cefa',
        nuke: '#ffffff',
        ammo: '#ffff00',
        slow: '#00ff00'
      };
      ctx.fillStyle = colors[p.powerType] || '#fff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      // Hexagon border for EVA style
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for(let i=0; i<6; i++) {
          const angle = (i * Math.PI) / 3;
          const x = p.x + Math.cos(angle) * (p.radius + 2);
          const y = p.y + Math.sin(angle) * (p.radius + 2);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 8px "JetBrains Mono"';
      ctx.textAlign = 'center';
      const labels = {
        speed: 'SPD',
        firepower: 'PWR',
        shield: 'PRO',
        nuke: 'NUK',
        ammo: 'AMMO',
        slow: 'SLO'
      };
      ctx.fillText(labels[p.powerType], p.x, p.y + 3);
    });

    ctx.restore(); // Restore from Screen Shake
  }, [gameState]);

  return (
    <canvas
      ref={canvasRef}
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      onClick={handleCanvasClick}
      onTouchStart={handleCanvasClick}
      className="w-full h-auto bg-black cursor-crosshair rounded-lg shadow-2xl touch-none eva-border"
      id="game-canvas"
    />
  );
};

export default GameCanvas;
