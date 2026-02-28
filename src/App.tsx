import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Trophy, RotateCcw, Play, Pause, Globe, ShieldAlert } from 'lucide-react';
import GameCanvas from './components/GameCanvas';
import { 
  GameState, 
  EntityType, 
  City, 
  Battery 
} from './types';
import { 
  CANVAS_WIDTH, 
  CANVAS_HEIGHT, 
  INITIAL_CITIES, 
  INITIAL_BATTERIES, 
  BATTERY_CONFIG, 
  LEVEL_CONFIG 
} from './constants';

const INITIAL_GAME_STATE: GameState = {
  score: 0,
  level: 1,
  isGameOver: false,
  isWin: false,
  isPaused: true, // Start paused for the menu
  language: 'zh',
  missiles: [],
  explosions: [],
  particles: [],
  cities: Array.from({ length: INITIAL_CITIES }, (_, i) => ({
    id: `city-${i}`,
    type: EntityType.CITY,
    x: 150 + i * 100 + (i > 2 ? 100 : 0), // Gap for middle battery
    y: CANVAS_HEIGHT - 40,
    isDestroyed: false,
    width: 30,
    height: 30
  })),
  batteries: [
    {
      id: 'bat-left',
      type: EntityType.BATTERY,
      x: BATTERY_CONFIG.left.x,
      y: CANVAS_HEIGHT - 40,
      ammo: BATTERY_CONFIG.left.ammo,
      maxAmmo: BATTERY_CONFIG.left.ammo,
      isDestroyed: false,
      width: 40,
      height: 20,
      position: 'left'
    },
    {
      id: 'bat-middle',
      type: EntityType.BATTERY,
      x: BATTERY_CONFIG.middle.x,
      y: CANVAS_HEIGHT - 40,
      ammo: BATTERY_CONFIG.middle.ammo,
      maxAmmo: BATTERY_CONFIG.middle.ammo,
      isDestroyed: false,
      width: 40,
      height: 20,
      position: 'middle'
    },
    {
      id: 'bat-right',
      type: EntityType.BATTERY,
      x: BATTERY_CONFIG.right.x,
      y: CANVAS_HEIGHT - 40,
      ammo: BATTERY_CONFIG.right.ammo,
      maxAmmo: BATTERY_CONFIG.right.ammo,
      isDestroyed: false,
      width: 40,
      height: 20,
      position: 'right'
    }
  ],
  powerUps: [],
  enemyMissilesToSpawn: LEVEL_CONFIG(1).missileCount,
  spawnTimer: 0,
  fireRateMultiplier: 1,
  explosionRadiusMultiplier: 1,
  shieldHits: 0,
  firepowerTimer: 0,
  slowTimer: 0,
  screenShake: 0
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>(INITIAL_GAME_STATE);
  const [hasStarted, setHasStarted] = useState(false);
  const [isIntro, setIsIntro] = useState(false);

  const resetGame = () => {
    setIsIntro(true);
    setTimeout(() => {
      setIsIntro(false);
      setGameState({
        ...INITIAL_GAME_STATE,
        isPaused: false,
        language: gameState.language
      });
      setHasStarted(true);
    }, 2500);
  };

  const toggleLanguage = () => {
    setGameState(prev => ({
      ...prev,
      language: prev.language === 'zh' ? 'en' : 'zh'
    }));
  };

  const t = {
    title: gameState.language === 'zh' ? 'ZHIHONH 新星防御' : 'ZHIHONH Nova Defense',
    score: gameState.language === 'zh' ? '得分' : 'Score',
    level: gameState.language === 'zh' ? '关卡' : 'Level',
    gameOver: gameState.language === 'zh' ? '游戏结束' : 'Game Over',
    win: gameState.language === 'zh' ? '最终胜利!' : 'Final Victory!',
    restart: gameState.language === 'zh' ? '再玩一次' : 'Play Again',
    start: gameState.language === 'zh' ? '开始游戏' : 'Start Game',
    paused: gameState.language === 'zh' ? '暂停' : 'Paused',
    resume: gameState.language === 'zh' ? '继续' : 'Resume',
    winDesc: gameState.language === 'zh' ? '你成功守护了所有城市，击退了所有进攻！' : 'You successfully protected all cities and repelled all attacks!',
    loseDesc: gameState.language === 'zh' ? '防御系统已崩溃，城市陷落。' : 'Defense system collapsed, cities have fallen.',
    intro: gameState.language === 'zh' 
      ? '使徒袭来。拦截敌方导弹，守护第三新东京市。\n\n• 点击屏幕发射拦截弹\n• 击毁敌人掉落强力道具\n• 护盾：抵御一次对建筑的攻击\n• 火力：10秒内发射额外子弹\n• 万炮齐发：清空全屏敌人\n• 坚持30个关卡以获得最终胜利'
      : 'Angels approaching. Intercept missiles and protect Tokyo-3.\n\n• Tap screen to fire interceptors\n• Destroy enemies to get power-ups\n• Shield: Block one attack on buildings\n• Firepower: Extra bullets for 10s\n• All-out: Clear all screen enemies\n• Survive 30 levels for final victory'
  };

  return (
    <div className="min-h-screen bg-eva-black text-white font-sans selection:bg-eva-blue/30 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="scanline" />
      
      {/* EVA Intro Overlay */}
      <AnimatePresence>
        {isIntro && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-eva-black flex flex-col items-center justify-center emergency-bg"
          >
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.3 }}
              className="text-center"
            >
              <div className="bg-eva-blue text-white px-8 py-4 text-6xl font-black italic tracking-tighter mb-4 border-4 border-white">
                EMERGENCY
              </div>
              <div className="text-eva-blue text-4xl font-bold tracking-[0.5em] uppercase eva-text-glow">
                Pattern Blue
              </div>
              <div className="mt-8 flex gap-2 justify-center">
                {[...Array(5)].map((_, i) => (
                  <motion.div 
                    key={i}
                    animate={{ opacity: [0, 1, 0] }}
                    transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.1 }}
                    className="w-4 h-4 bg-eva-blue rotate-45"
                  />
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="w-full max-w-[800px] flex justify-between items-end mb-4 px-2 border-b border-eva-blue/30 pb-2">
        <div className="flex flex-col">
          <h1 className="text-3xl font-black tracking-tighter text-eva-blue italic eva-text-glow">
            {t.title}
          </h1>
          <div className="flex gap-4 text-[10px] font-mono text-eva-blue/60 uppercase tracking-widest mt-1">
            <span className="bg-eva-blue/10 px-2">LVL: {gameState.level} / 30</span>
            <span className="bg-eva-blue/10 px-2">SCR: {gameState.score}</span>
          </div>
        </div>
        
        <div className="flex gap-2">
          <button 
            onClick={toggleLanguage}
            className="p-2 rounded-none bg-neutral-900 border border-eva-blue/30 hover:bg-eva-blue/20 transition-colors"
            title="Toggle Language"
          >
            <Globe size={18} className="text-eva-blue" />
          </button>
          <button 
            onClick={() => setGameState(prev => ({ ...prev, isPaused: !prev.isPaused }))}
            className="p-2 rounded-none bg-neutral-900 border border-eva-blue/30 hover:bg-eva-blue/20 transition-colors"
          >
            {gameState.isPaused ? <Play size={18} className="text-eva-blue" /> : <Pause size={18} className="text-eva-blue" />}
          </button>
          <button 
            onClick={resetGame}
            className="p-2 rounded-none bg-neutral-900 border border-eva-blue/30 hover:bg-eva-blue/20 transition-colors"
          >
            <RotateCcw size={18} className="text-eva-blue" />
          </button>
        </div>
      </div>

      {/* Game Container */}
      <div className="relative group">
        <GameCanvas gameState={gameState} setGameState={setGameState} />
        
        {/* Overlays */}
        <AnimatePresence>
          {(!hasStarted || gameState.isGameOver || gameState.isWin || gameState.isPaused) && !isIntro && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center rounded-lg z-50"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-neutral-950 border-2 border-eva-blue p-8 shadow-[0_0_30px_rgba(0,210,255,0.2)] text-center max-w-sm w-full mx-4 relative overflow-hidden"
              >
                {/* Decorative Hexagons */}
                <div className="absolute -top-10 -right-10 w-24 h-24 border border-eva-blue/20 rotate-12 pointer-events-none" />
                <div className="absolute -bottom-10 -left-10 w-24 h-24 border border-eva-blue/20 -rotate-12 pointer-events-none" />

                {!hasStarted ? (
                  <>
                    <h2 className="text-5xl font-black mb-2 text-eva-blue italic tracking-tighter uppercase eva-text-glow">
                      NERV
                    </h2>
                    <h3 className="text-lg font-bold mb-6 text-white uppercase tracking-[0.3em] border-y border-white/20 py-1">
                      {gameState.language === 'zh' ? '防御系统' : 'DEFENSE SYSTEM'}
                    </h3>
                    <div className="text-neutral-400 mb-8 text-[10px] font-mono leading-relaxed uppercase whitespace-pre-line text-left bg-white/5 p-4 border border-white/10">
                      {t.intro}
                    </div>
                  </>
                ) : gameState.isWin ? (
                  <>
                    <div className="w-16 h-16 bg-emerald-500/20 border border-emerald-500 rounded-none flex items-center justify-center mx-auto mb-4 rotate-45">
                      <Trophy className="text-emerald-400 -rotate-45" size={32} />
                    </div>
                    <h2 className="text-3xl font-black mb-2 text-emerald-400 uppercase tracking-tighter italic">{t.win}</h2>
                    <p className="text-neutral-400 mb-6 text-xs font-mono uppercase">{t.winDesc}</p>
                  </>
                ) : gameState.isGameOver ? (
                  <>
                    <div className="w-16 h-16 bg-eva-red/20 border border-eva-red rounded-none flex items-center justify-center mx-auto mb-4 rotate-45">
                      <ShieldAlert className="text-eva-red -rotate-45" size={32} />
                    </div>
                    <h2 className="text-3xl font-black mb-2 text-eva-red uppercase tracking-tighter italic">{t.gameOver}</h2>
                    <p className="text-neutral-400 mb-6 text-xs font-mono uppercase">{t.loseDesc}</p>
                  </>
                ) : (
                  <>
                    <h2 className="text-3xl font-black mb-6 text-eva-blue uppercase tracking-tighter italic">{t.paused}</h2>
                  </>
                )}

                <div className="space-y-3">
                  <button 
                    onClick={!hasStarted ? resetGame : (gameState.isPaused ? () => setGameState(prev => ({ ...prev, isPaused: false })) : resetGame)}
                    className="w-full py-4 px-6 bg-eva-blue hover:bg-eva-blue/80 text-eva-black font-black uppercase tracking-widest transition-all shadow-lg shadow-eva-blue/20 flex items-center justify-center gap-2"
                  >
                    {!hasStarted ? <Play size={18} fill="currentColor" /> : (gameState.isPaused ? <Play size={18} fill="currentColor" /> : <RotateCcw size={18} />)}
                    {!hasStarted ? t.start : (gameState.isPaused ? t.resume : t.restart)}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* HUD Elements */}
        <div className="absolute top-4 left-4 pointer-events-none flex flex-col gap-1">
          <div className="text-[9px] font-mono text-eva-blue uppercase tracking-tighter bg-eva-blue/10 px-1">
            MAGI System: Active
          </div>
          <div className="h-1.5 w-40 bg-neutral-900 border border-eva-blue/20 overflow-hidden">
            <motion.div 
              className="h-full bg-eva-blue"
              animate={{ width: `${(gameState.level / 30) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* Footer / Instructions */}
      <div className="mt-6 text-eva-blue/60 text-[10px] font-mono flex flex-col items-center gap-2 uppercase tracking-widest">
        <p className="flex items-center gap-2">
          <span className="px-2 py-0.5 bg-eva-blue text-eva-black font-bold">INPUT</span>
          {gameState.language === 'zh' ? '发射拦截导弹' : 'TO FIRE INTERCEPTORS'}
        </p>
        <div className="flex gap-8 mt-2 opacity-80">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-[#00ffff] rotate-45" />
            <span>{gameState.language === 'zh' ? '射速提升' : 'SPD UP'}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-[#ff00ff] rotate-45" />
            <span>{gameState.language === 'zh' ? '火力增强' : 'PWR UP'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
