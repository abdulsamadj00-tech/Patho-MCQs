import React, { useState, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  BookOpen, 
  Clock, 
  Trophy, 
  Flame, 
  ChevronRight, 
  ChevronLeft, 
  RotateCcw, 
  Settings, 
  CheckCircle2, 
  XCircle, 
  Lightbulb,
  Wifi,
  WifiOff,
  BarChart3,
  BrainCircuit,
  GraduationCap,
  Zap,
  Star,
  ShieldCheck,
  Timer,
  Medal,
  CloudDownload,
  RefreshCw
} from "lucide-react";
import confetti from "canvas-confetti";
import { Toaster, toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";

import { MCQ, AppMode, QuizState, SessionResult, BadgeType } from "./types";
import { masterDatabase } from "./data/offlineData";
import { generateOnlineMCQs } from "./services/geminiService";

const BADGES: Record<string, BadgeType> = {
  PERFECT_SCORE: {
    id: "perfect_score",
    name: "Perfect Block",
    description: "Scored 100% on a question block",
    icon: "🏆",
    color: "bg-yellow-100 text-yellow-700 border-yellow-200"
  },
  STREAK_MASTER: {
    id: "streak_master",
    name: "Streak Master",
    description: "Achieved a streak of 5 or more",
    icon: "🔥",
    color: "bg-orange-100 text-orange-700 border-orange-200"
  },
  SPEED_DEMON: {
    id: "speed_demon",
    name: "Speed Demon",
    description: "Finished with more than 50% time remaining",
    icon: "⚡",
    color: "bg-blue-100 text-blue-700 border-blue-200"
  },
  TOPIC_EXPERT: {
    id: "topic_expert",
    name: "Topic Expert",
    description: "Mastered a specific pathology topic",
    icon: "🧠",
    color: "bg-purple-100 text-purple-700 border-purple-200"
  },
  TOPIC_STREAK: {
    id: "topic_streak",
    name: "Topic Specialist",
    description: "Achieved a 5-question streak in a single topic",
    icon: "🎯",
    color: "bg-emerald-100 text-emerald-700 border-emerald-200"
  }
};

const CircularTimer = ({ seconds, totalSeconds }: { seconds: number; totalSeconds: number }) => {
  const percentage = (seconds / totalSeconds) * 100;
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;
  
  const isUrgent = seconds < 60;

  return (
    <div className="relative flex items-center justify-center w-12 h-12">
      <svg className="w-full h-full transform -rotate-90">
        <circle
          cx="24"
          cy="24"
          r={radius}
          stroke="currentColor"
          strokeWidth="3"
          fill="transparent"
          className="text-slate-100"
        />
        <motion.circle
          cx="24"
          cy="24"
          r={radius}
          stroke="currentColor"
          strokeWidth="3"
          fill="transparent"
          strokeDasharray={circumference}
          animate={{ strokeDashoffset }}
          transition={{ duration: 1, ease: "linear" }}
          className={cn(
            "transition-colors duration-300",
            isUrgent ? "text-red-500" : "text-blue-600"
          )}
        />
      </svg>
      <div className={cn(
        "absolute text-[10px] font-bold font-mono",
        isUrgent ? "text-red-600 animate-pulse" : "text-slate-700"
      )}>
        {Math.floor(seconds / 60)}:{(seconds % 60).toString().padStart(2, '0')}
      </div>
    </div>
  );
};

export default function App() {
  // Navigation
  const [screen, setScreen] = useState<"setup" | "quiz" | "results">("setup");
  
  // App State
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [isManualMode, setIsManualMode] = useState(false);
  const [quizConfig, setQuizConfig] = useState<QuizState>({
    blockSize: 10,
    customSize: 15,
    mode: "timed",
    timerMinutes: 30,
    selectedTopics: [],
    selectedDiffs: ["Easy", "Normal", "Hard", "Harder"],
    selectedSources: ["Pathoma", "Robbins", "Kaplan"],
  });

  // Session State
  const [questions, setQuestions] = useState<MCQ[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);
  const [showQuitConfirm, setShowQuitConfirm] = useState(false);
  const [showSyncCenter, setShowSyncCenter] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [selectedSyncTopic, setSelectedSyncTopic] = useState<string>("Random");
  const [sessionResult, setSessionResult] = useState<SessionResult | null>(null);
  const [xpPopups, setXpPopups] = useState<{id: number, xp: number}[]>([]);
  const [totalXP, setTotalXP] = useState(() => {
    const saved = localStorage.getItem("pathopro_total_xp");
    return saved ? parseInt(saved) : 0;
  });
  const [leaderboard, setLeaderboard] = useState<{score: number, date: number, accuracy: number}[]>(() => {
    const saved = localStorage.getItem("pathopro_leaderboard");
    return saved ? JSON.parse(saved) : [];
  });
  const [downloadedQuestions, setDownloadedQuestions] = useState<MCQ[]>(() => {
    const saved = localStorage.getItem("pathopro_downloaded_qs");
    return saved ? JSON.parse(saved) : [];
  });

  // Combined Database
  const fullDatabase = useMemo(() => [...masterDatabase, ...downloadedQuestions], [downloadedQuestions]);

  // Online/Offline Detection
  useEffect(() => {
    if (isManualMode) return;

    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Back online! AI Question Bank enabled.");
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast.warning("Offline mode. Using built-in question bank.");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [isManualMode]);

  const toggleManualMode = () => {
    const nextMode = !isOnline;
    setIsOnline(nextMode);
    setIsManualMode(true);
    toast.success(`Switched to ${nextMode ? "ONLINE" : "OFFLINE"} mode manually`);
  };

  const resetToAutoMode = () => {
    setIsManualMode(false);
    setIsOnline(navigator.onLine);
    toast.info("Auto-detection restored");
  };

  // Timer logic
  useEffect(() => {
    let timer: any;
    if (screen === "quiz" && quizConfig.mode === "timed" && timeLeft > 0) {
      timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            finishQuiz();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [screen, timeLeft, quizConfig.mode]);

  // Derived Data
  const availableTopics = useMemo(() => [...new Set(fullDatabase.map(q => q.topic))].sort(), [fullDatabase]);
  const currentQuestion = questions[currentIndex];
  const progress = questions.length > 0 ? ((currentIndex + 1) / questions.length) * 100 : 0;

  const userLevel = Math.floor(totalXP / 1000) + 1;
  const xpInCurrentLevel = totalXP % 1000;
  const xpProgress = (xpInCurrentLevel / 1000) * 100;

  // Initialize topics if empty
  useEffect(() => {
    if (quizConfig.selectedTopics.length === 0) {
      setQuizConfig(prev => ({ ...prev, selectedTopics: availableTopics }));
    }
  }, [availableTopics, quizConfig.selectedTopics.length]);

  // Handlers
  const startQuiz = async () => {
    setIsLoading(true);
    try {
      let selectedQuestions: MCQ[] = [];
      
      if (isOnline) {
        // Online mode: Fetch from Gemini
        const count = quizConfig.blockSize === "all" ? 20 : (quizConfig.blockSize === "custom" ? quizConfig.customSize : quizConfig.blockSize);
        selectedQuestions = await generateOnlineMCQs(quizConfig.selectedTopics, count);
      } else {
        // Offline mode: Filter local DB
        const filtered = fullDatabase.filter(q => 
          quizConfig.selectedTopics.includes(q.topic) &&
          quizConfig.selectedDiffs.includes(q.difficulty) &&
          quizConfig.selectedSources.includes(q.source)
        );
        
        const count = quizConfig.blockSize === "all" ? filtered.length : (quizConfig.blockSize === "custom" ? quizConfig.customSize : quizConfig.blockSize);
        selectedQuestions = [...filtered].sort(() => Math.random() - 0.5).slice(0, count);
      }

      if (selectedQuestions.length === 0) {
        toast.error("No questions match your filters.");
        setIsLoading(false);
        return;
      }

      setQuestions(selectedQuestions);
      setAnswers(new Array(selectedQuestions.length).fill(null));
      setCurrentIndex(0);
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setTimeLeft(quizConfig.timerMinutes * 60);
      setShowExplanation(false);
      setScreen("quiz");
    } catch (error) {
      toast.error("Failed to load questions. Try offline mode.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnswer = (optionIndex: number) => {
    if (answers[currentIndex] !== null) return;

    const isCorrect = optionIndex === currentQuestion.correct;
    const newAnswers = [...answers];
    newAnswers[currentIndex] = optionIndex;
    setAnswers(newAnswers);

    if (isCorrect) {
      setScore(prev => prev + 1);
      setStreak(prev => {
        const newStreak = prev + 1;
        if (newStreak > bestStreak) setBestStreak(newStreak);
        return newStreak;
      });

      // Add XP popup
      const id = Date.now();
      setXpPopups(prev => [...prev, { id, xp: 10 }]);
      setTimeout(() => setXpPopups(prev => prev.filter(p => p.id !== id)), 1000);

      if (streak + 1 >= 3) {
        confetti({
          particleCount: 50,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#1b56d2', '#60a5fa', '#059669']
        });
      }
    } else {
      setStreak(0);
    }

    if (quizConfig.mode === "tutor") {
      setShowExplanation(true);
    } else {
      // In timed mode, auto-advance after a short delay
      // But allow user to interrupt by clicking "Show Explanation"
      const timer = setTimeout(() => {
        if (!showExplanation) {
          if (currentIndex < questions.length - 1) {
            setCurrentIndex(prev => prev + 1);
          } else {
            finishQuiz();
          }
        }
      }, 1500);
      return () => clearTimeout(timer);
    }
  };

  const finishQuiz = () => {
    const topicPerf: Record<string, { correct: number; total: number }> = {};
    questions.forEach((q, i) => {
      if (!topicPerf[q.topic]) topicPerf[q.topic] = { correct: 0, total: 0 };
      topicPerf[q.topic].total++;
      if (answers[i] === q.correct) topicPerf[q.topic].correct++;
    });

    const earnedBadges: BadgeType[] = [];
    if (score === questions.length && questions.length >= 5) earnedBadges.push(BADGES.PERFECT_SCORE);
    if (bestStreak >= 5) earnedBadges.push(BADGES.STREAK_MASTER);
    if (quizConfig.mode === "timed" && timeLeft > (quizConfig.timerMinutes * 60) / 2 && score / questions.length >= 0.7) {
      earnedBadges.push(BADGES.SPEED_DEMON);
    }
    
    // Check for topic mastery
    Object.entries(topicPerf).forEach(([topic, data]) => {
      if (data.total >= 3 && data.correct === data.total) {
        if (!earnedBadges.includes(BADGES.TOPIC_EXPERT)) {
          earnedBadges.push({
            ...BADGES.TOPIC_EXPERT,
            description: `Mastered ${topic} with 100% accuracy`
          });
        }
      }
    });

    // Check for topic streaks
    const topicStreaks: Record<string, number> = {};
    const maxTopicStreaks: Record<string, number> = {};
    
    questions.forEach((q, i) => {
      if (answers[i] === q.correct) {
        topicStreaks[q.topic] = (topicStreaks[q.topic] || 0) + 1;
        maxTopicStreaks[q.topic] = Math.max(maxTopicStreaks[q.topic] || 0, topicStreaks[q.topic]);
      } else {
        topicStreaks[q.topic] = 0;
      }
    });

    Object.entries(maxTopicStreaks).forEach(([topic, streak]) => {
      if (streak >= 5) {
        earnedBadges.push({
          ...BADGES.TOPIC_STREAK,
          id: `topic_streak_${topic}`,
          name: `${topic} Specialist`,
          description: `Achieved a 5-question streak in ${topic}`
        });
      }
    });

    const xpGained = (score * 10) + (bestStreak * 5) + (earnedBadges.length * 50);
    const newTotalXP = totalXP + xpGained;
    setTotalXP(newTotalXP);
    localStorage.setItem("pathopro_total_xp", newTotalXP.toString());

    // Update Leaderboard
    const newEntry = { score: xpGained, date: Date.now(), accuracy: Math.round((score / questions.length) * 100) };
    const updatedLeaderboard = [newEntry, ...leaderboard].sort((a, b) => b.score - a.score).slice(0, 5);
    setLeaderboard(updatedLeaderboard);
    localStorage.setItem("pathopro_leaderboard", JSON.stringify(updatedLeaderboard));

    // Check for Level Up
    const oldLevel = Math.floor(totalXP / 1000) + 1;
    const newLevel = Math.floor(newTotalXP / 1000) + 1;
    if (newLevel > oldLevel) {
      setTimeout(() => {
        confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#2563eb', '#3b82f6', '#60a5fa']
        });
        toast.success(`LEVEL UP! You are now Level ${newLevel}!`, {
          description: "Keep mastering pathology to reach the next tier.",
          duration: 5000,
        });
      }, 1000);
    }

    setSessionResult({
      correct: score,
      total: questions.length,
      bestStreak: bestStreak,
      topicPerformance: topicPerf,
      timestamp: Date.now(),
      earnedBadges,
      xpGained
    });
    setScreen("results");
    confetti({
      particleCount: 150,
      spread: 100,
      origin: { y: 0.6 }
    });
  };

  const downloadNewQuestions = async () => {
    if (!isOnline) {
      toast.error("You must be online to download new questions.");
      return;
    }
    
    setIsSyncing(true);
    setSyncProgress(0);
    
    // Simulate progress while waiting for AI
    const progressInterval = setInterval(() => {
      setSyncProgress(prev => {
        if (prev >= 90) return prev;
        return prev + Math.random() * 5;
      });
    }, 400);

    try {
      const topicsToDownload = selectedSyncTopic === "Random" 
        ? [...availableTopics].sort(() => Math.random() - 0.5).slice(0, 3)
        : [selectedSyncTopic];
        
      const newQs = await generateOnlineMCQs(topicsToDownload, 20);
      
      setSyncProgress(100);
      setTimeout(() => {
        const updated = [...downloadedQuestions, ...newQs];
        setDownloadedQuestions(updated);
        localStorage.setItem("pathopro_downloaded_qs", JSON.stringify(updated));
        toast.success(`Successfully downloaded 20 new questions for ${topicsToDownload.join(", ")}!`);
        setSyncProgress(0);
        setIsSyncing(false);
      }, 500);
    } catch (error) {
      toast.error("Failed to download questions. Please try again.");
      setIsSyncing(false);
      setSyncProgress(0);
    } finally {
      clearInterval(progressInterval);
    }
  };

  const clearDownloadedData = () => {
    if (confirm("Are you sure you want to clear all downloaded questions? This cannot be undone.")) {
      setDownloadedQuestions([]);
      localStorage.removeItem("pathopro_downloaded_qs");
      toast.info("Downloaded data cleared.");
    }
  };

  return (
    <div className="min-h-screen font-sans selection:bg-blue-100">
      <Toaster position="top-center" richColors />
      
      {/* Header */}
      <header className="sticky top-0 z-50 glass border-b border-border/40 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600 p-2 rounded-xl shadow-lg shadow-blue-200 animate-float">
            <BrainCircuit className="text-white w-5 h-5" />
          </div>
          <div className="flex flex-col -space-y-1">
            <h1 className="font-serif text-xl tracking-tight font-bold">
              Patho<span className="text-blue-600">Pro</span>
            </h1>
            <span className="text-[8px] font-black uppercase tracking-[0.1em] text-slate-400">
              By Abdul Samad Jamali
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-slate-100 rounded-full p-1 border border-slate-200">
            <button
              onClick={toggleManualMode}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider transition-all",
                isOnline 
                  ? "bg-emerald-500 text-white shadow-sm" 
                  : "text-slate-400 hover:text-slate-600"
              )}
            >
              <Wifi className="w-3 h-3" />
              Online
            </button>
            <button
              onClick={toggleManualMode}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider transition-all",
                !isOnline 
                  ? "bg-slate-600 text-white shadow-sm" 
                  : "text-slate-400 hover:text-slate-600"
              )}
            >
              <WifiOff className="w-3 h-3" />
              Offline
            </button>
          </div>

          {isManualMode && (
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={resetToAutoMode}
              className="w-8 h-8 text-blue-600 hover:bg-blue-50"
              title="Reset to Auto-detection"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
          )}

          <div className="flex flex-col items-end mr-2" title={`${totalXP} Total XP`}>
            <div className="flex items-center gap-1.5">
              <div className="w-6 h-6 rounded-lg bg-blue-600 flex items-center justify-center text-[10px] font-black text-white shadow-sm">
                {userLevel}
              </div>
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Level</span>
            </div>
            <div className="w-20 h-1 bg-slate-100 rounded-full mt-1 overflow-hidden">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${xpProgress}%` }}
                className="h-full bg-blue-500"
              />
            </div>
          </div>

          <Button 
            variant="default" 
            size="sm" 
            className={cn(
              "rounded-full border shadow-none gap-2 h-9 transition-all relative overflow-hidden",
              isSyncing 
                ? "bg-blue-600 text-white border-blue-700" 
                : "bg-blue-50 text-blue-600 hover:bg-blue-100 border-blue-200"
            )}
            onClick={() => setShowSyncCenter(true)}
          >
            {isSyncing ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <CloudDownload className="w-4 h-4" />
            )}
            <span className="text-[10px] font-black uppercase tracking-wider hidden sm:inline">
              {isSyncing ? `${Math.round(syncProgress)}%` : "Sync DB"}
            </span>
            {isSyncing && (
              <motion.div 
                className="absolute bottom-0 left-0 h-1 bg-white/30"
                initial={{ width: 0 }}
                animate={{ width: `${syncProgress}%` }}
              />
            )}
          </Button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 md:p-6">
        <AnimatePresence mode="wait">
          {screen === "setup" && (
            <motion.div
              key="setup"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="space-y-2">
                <h2 className="text-3xl font-serif font-bold text-ink">Configure Your Block</h2>
                <p className="text-ink-3">Select your high-yield topics and test parameters.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card className="bg-white/50 border-border/60 group cursor-pointer hover:border-blue-400 transition-all" onClick={() => setShowSyncCenter(true)}>
                  <CardContent className="pt-6 text-center relative">
                    <div className="text-2xl font-bold text-blue-600">{fullDatabase.length}</div>
                    <div className="text-[10px] uppercase font-bold text-ink-4 tracking-widest">Total Qs</div>
                    <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                      <CloudDownload className="w-3 h-3 text-blue-500" />
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-white/50 border-border/60">
                  <CardContent className="pt-6 text-center">
                    <div className="text-2xl font-bold text-blue-600">{availableTopics.length}</div>
                    <div className="text-[10px] uppercase font-bold text-ink-4 tracking-widest">Topics</div>
                  </CardContent>
                </Card>
                <Card className="bg-white/50 border-border/60">
                  <CardContent className="pt-6 text-center">
                    <div className="text-2xl font-bold text-blue-600">{totalXP}</div>
                    <div className="text-[10px] uppercase font-bold text-ink-4 tracking-widest">Total XP</div>
                  </CardContent>
                </Card>
              </div>

              {/* Explicit Download Action */}
              <motion.div
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                onClick={() => setShowSyncCenter(true)}
                className="cursor-pointer group"
              >
                <div className="bg-gradient-to-r from-blue-600 to-blue-700 p-6 rounded-3xl shadow-xl shadow-blue-200 flex items-center justify-between overflow-hidden relative">
                  <div className="relative z-10">
                    <h3 className="text-white font-bold text-lg">Increase Offline QBank</h3>
                    <p className="text-blue-100 text-xs">Download new high-yield pathology packs</p>
                  </div>
                  <div className="bg-white/20 p-3 rounded-2xl relative z-10">
                    <Wifi className="w-6 h-6 text-white" />
                  </div>
                  {/* Decorative background icon */}
                  <CloudDownload className="absolute -right-4 -bottom-4 w-24 h-24 text-white/10 -rotate-12" />
                </div>
              </motion.div>

              {/* Leaderboard Section */}
              {leaderboard.length > 0 && (
                <div className="space-y-4">
                  <label className="text-xs font-bold uppercase tracking-widest text-ink-4 flex items-center gap-2">
                    <Trophy className="w-3 h-3 text-orange-500" /> Personal Hall of Fame
                  </label>
                  <div className="bg-white/50 border border-border/60 rounded-3xl overflow-hidden">
                    {leaderboard.map((entry, i) => (
                      <div key={i} className={cn(
                        "flex items-center justify-between p-4 border-b border-slate-100 last:border-0",
                        i === 0 && "bg-blue-50/30"
                      )}>
                        <div className="flex items-center gap-4">
                          <div className={cn(
                            "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black",
                            i === 0 ? "bg-orange-100 text-orange-600" : "bg-slate-100 text-slate-400"
                          )}>
                            {i + 1}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-700">
                              {new Date(entry.date).toLocaleDateString()}
                            </div>
                            <div className="text-[10px] text-slate-400 font-medium">
                              {entry.accuracy}% Accuracy
                            </div>
                          </div>
                        </div>
                        <div className="text-sm font-black text-blue-600">
                          +{entry.score} XP
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div className="space-y-3">
                  <label className="text-xs font-bold uppercase tracking-widest text-ink-4 flex items-center gap-2">
                    <Clock className="w-3 h-3" /> Block Size
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[10, 20, 40, "all", "custom"].map((size) => (
                      <Button
                        key={size}
                        variant={quizConfig.blockSize === size ? "default" : "outline"}
                        onClick={() => setQuizConfig(prev => ({ ...prev, blockSize: size as any }))}
                        className="rounded-full px-6"
                      >
                        {size === "all" ? "All" : size === "custom" ? "Custom" : `${size} Qs`}
                      </Button>
                    ))}
                  </div>
                  {quizConfig.blockSize === "custom" && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
                      <input 
                        type="number" 
                        value={quizConfig.customSize}
                        onChange={(e) => setQuizConfig(prev => ({ ...prev, customSize: parseInt(e.target.value) || 1 }))}
                        className="w-full p-3 rounded-xl border border-border bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                        placeholder="Enter number of questions..."
                      />
                    </motion.div>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="text-xs font-bold uppercase tracking-widest text-ink-4 flex items-center gap-2">
                    <GraduationCap className="w-3 h-3" /> Mode
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setQuizConfig(prev => ({ ...prev, mode: "timed" }))}
                      className={cn(
                        "p-4 rounded-2xl border-2 text-left transition-all",
                        quizConfig.mode === "timed" ? "border-blue-600 bg-blue-50/50" : "border-border bg-white hover:border-blue-200"
                      )}
                    >
                      <Clock className={cn("w-6 h-6 mb-2", quizConfig.mode === "timed" ? "text-blue-600" : "text-ink-4")} />
                      <div className="font-bold text-sm">Timed Mode</div>
                      <div className="text-[10px] text-ink-3">Simulate real exam pressure</div>
                    </button>
                    <button
                      onClick={() => setQuizConfig(prev => ({ ...prev, mode: "tutor" }))}
                      className={cn(
                        "p-4 rounded-2xl border-2 text-left transition-all",
                        quizConfig.mode === "tutor" ? "border-blue-600 bg-blue-50/50" : "border-border bg-white hover:border-blue-200"
                      )}
                    >
                      <BookOpen className={cn("w-6 h-6 mb-2", quizConfig.mode === "tutor" ? "text-blue-600" : "text-ink-4")} />
                      <div className="font-bold text-sm">Tutor Mode</div>
                      <div className="text-[10px] text-ink-3">Instant feedback & explanations</div>
                    </button>
                  </div>
                </div>

                <AnimatePresence>
                  {quizConfig.mode === "timed" && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }} 
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-3 overflow-hidden"
                    >
                      <label className="text-xs font-bold uppercase tracking-widest text-ink-4 flex items-center gap-2">
                        <Clock className="w-3 h-3" /> Timer Duration
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {[5, 10, 15, 20, 30, "custom"].map((time) => {
                          const isSelected = time === "custom" 
                            ? ![5, 10, 15, 20, 30].includes(quizConfig.timerMinutes)
                            : quizConfig.timerMinutes === time;
                          
                          return (
                            <Button
                              key={time}
                              variant={isSelected ? "default" : "outline"}
                              onClick={() => {
                                if (time !== "custom") {
                                  setQuizConfig(prev => ({ ...prev, timerMinutes: time as number }));
                                } else if (!isSelected) {
                                  setQuizConfig(prev => ({ ...prev, timerMinutes: 45 })); // Default custom
                                }
                              }}
                              className="rounded-full px-6"
                            >
                              {time === "custom" ? "Custom" : `${time} min`}
                            </Button>
                          );
                        })}
                      </div>
                      {![5, 10, 15, 20, 30].includes(quizConfig.timerMinutes) && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}>
                          <input 
                            type="number" 
                            value={quizConfig.timerMinutes}
                            onChange={(e) => setQuizConfig(prev => ({ ...prev, timerMinutes: Math.max(1, parseInt(e.target.value) || 1) }))}
                            className="w-full p-3 rounded-xl border border-border bg-white focus:ring-2 focus:ring-blue-500 outline-none"
                            placeholder="Enter minutes..."
                          />
                        </motion.div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-bold uppercase tracking-widest text-ink-4 flex items-center gap-2">
                      <BarChart3 className="w-3 h-3" /> Chapters & Topics
                    </label>
                    <div className="flex gap-2">
                      <Button 
                        variant="link" 
                        size="sm" 
                        onClick={() => setQuizConfig(prev => ({ 
                          ...prev, 
                          selectedTopics: availableTopics 
                        }))}
                        className="text-[10px] uppercase font-bold p-0 h-auto"
                      >
                        Select All
                      </Button>
                      <Button 
                        variant="link" 
                        size="sm" 
                        onClick={() => setQuizConfig(prev => ({ 
                          ...prev, 
                          selectedTopics: [] 
                        }))}
                        className="text-[10px] uppercase font-bold p-0 h-auto text-slate-400"
                      >
                        Clear
                      </Button>
                    </div>
                  </div>
                  <ScrollArea className="h-[300px] rounded-2xl border border-border bg-white p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {availableTopics.map(topic => (
                        <button
                          key={topic}
                          onClick={() => setQuizConfig(prev => ({
                            ...prev,
                            selectedTopics: prev.selectedTopics.includes(topic) 
                              ? prev.selectedTopics.filter(t => t !== topic)
                              : [...prev.selectedTopics, topic]
                          }))}
                          className={cn(
                            "flex items-center justify-between p-3 rounded-xl border-2 text-left transition-all",
                            quizConfig.selectedTopics.includes(topic)
                              ? "bg-blue-50 border-blue-600 shadow-sm"
                              : "bg-white border-slate-100 text-slate-600 hover:border-blue-200"
                          )}
                        >
                          <span className={cn(
                            "text-xs font-bold truncate pr-2",
                            quizConfig.selectedTopics.includes(topic) ? "text-blue-700" : "text-slate-600"
                          )}>
                            {topic}
                          </span>
                          {quizConfig.selectedTopics.includes(topic) && (
                            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              </div>

              <Button 
                onClick={startQuiz} 
                disabled={isLoading || quizConfig.selectedTopics.length === 0}
                className="w-full py-8 rounded-2xl text-lg font-bold shadow-xl shadow-blue-200 bg-blue-600 hover:bg-blue-700 transition-all active:scale-[0.98]"
              >
                {isLoading ? (
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Generating Block...
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Trophy className="w-5 h-5" />
                    Start Exam Session
                  </div>
                )}
              </Button>
            </motion.div>
          )}

          {screen === "quiz" && currentQuestion && (
            <motion.div
              key="quiz"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.02 }}
              className="space-y-6"
            >
              {/* Quiz Header */}
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100 px-3 py-1 font-bold">
                      {currentQuestion.topic}
                    </Badge>
                    <Badge 
                      variant="outline" 
                      className={cn(
                        "px-3 py-1 font-bold shadow-sm",
                        currentQuestion.difficulty === "Easy" && "border-emerald-200 text-emerald-700 bg-emerald-50",
                        currentQuestion.difficulty === "Normal" && "border-blue-200 text-blue-700 bg-blue-50",
                        currentQuestion.difficulty === "Hard" && "border-orange-200 text-orange-700 bg-orange-50",
                        currentQuestion.difficulty === "Harder" && "border-red-200 text-red-700 bg-red-50"
                      )}
                    >
                      {currentQuestion.difficulty}
                    </Badge>
                    <Badge variant="outline" className="text-slate-400 border-slate-100 px-2 py-1 text-[10px] uppercase font-black tracking-widest">
                      {currentQuestion.source}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-4">
                    {quizConfig.mode === "timed" && (
                      <CircularTimer seconds={timeLeft} totalSeconds={quizConfig.timerMinutes * 60} />
                    )}
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => setShowQuitConfirm(true)}
                      className="h-8 px-2 text-red-500 hover:bg-red-50 hover:text-red-600 rounded-lg"
                    >
                      <XCircle className="w-4 h-4 mr-1" />
                      <span className="text-[10px] font-black uppercase tracking-wider">Quit</span>
                    </Button>
                    <div className="bg-slate-100 px-3 py-1.5 rounded-xl text-xs font-bold text-ink-3 border border-slate-200 shadow-sm">
                      {currentIndex + 1} / {questions.length}
                    </div>
                  </div>
                </div>
                <div className="relative h-2 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200/50 shadow-inner">
                  <motion.div 
                    className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 to-blue-600"
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                    transition={{ type: "spring", stiffness: 50, damping: 20 }}
                  />
                </div>
              </div>

              {/* Streak Bar */}
              <div className="relative">
                <AnimatePresence>
                  {xpPopups.map(popup => (
                    <motion.div
                      key={popup.id}
                      initial={{ opacity: 0, y: 0, scale: 0.5 }}
                      animate={{ opacity: 1, y: -40, scale: 1.2 }}
                      exit={{ opacity: 0 }}
                      className="absolute left-1/2 -translate-x-1/2 text-blue-600 font-black text-2xl pointer-events-none z-50 drop-shadow-[0_0_8px_rgba(37,99,235,0.6)]"
                    >
                      +{popup.xp} XP
                    </motion.div>
                  ))}
                </AnimatePresence>
                
                <motion.div 
                  animate={streak > 0 ? { scale: [1, 1.05, 1] } : {}}
                  className={cn(
                    "flex items-center gap-2 p-3 rounded-2xl border transition-all duration-500",
                    streak >= 3 ? "bg-orange-50 border-orange-200 shadow-lg shadow-orange-100" : "bg-slate-50/50 border-slate-100"
                  )}
                >
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <motion.div
                      key={i}
                      animate={i < streak ? { scale: [1, 1.3, 1], rotate: [0, 10, -10, 0] } : {}}
                    >
                      <Flame className={cn("w-5 h-5", i < streak ? "text-orange-500 fill-orange-500" : "text-slate-200")} />
                    </motion.div>
                  ))}
                </div>
                <span className={cn(
                  "text-xs font-black uppercase tracking-tighter ml-auto",
                  streak >= 3 ? "text-orange-600" : "text-slate-400"
                )}>
                  {streak > 1 ? `COMBO x${streak}` : "STREAK"}
                </span>
              </motion.div>
            </div>

              {/* Question Card */}
              <Card className="border-none shadow-2xl shadow-blue-900/5 overflow-hidden rounded-3xl">
                <CardHeader className="bg-gradient-to-br from-slate-50 to-white border-b border-slate-100 p-6 md:p-8">
                  <motion.div
                    key={currentIndex}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, ease: "easeOut" }}
                    className="space-y-4"
                  >
                    <div className="flex items-center gap-2 text-blue-600">
                      <Zap className="w-4 h-4 fill-current" />
                      <span className="text-[10px] font-black uppercase tracking-[0.2em]">Clinical Case</span>
                    </div>
                    <CardTitle className="font-serif text-xl md:text-2xl leading-relaxed text-ink font-medium">
                      {currentQuestion.question}
                    </CardTitle>
                  </motion.div>
                </CardHeader>
                <CardContent className="p-6 md:p-8 space-y-4 bg-white">
                  {currentQuestion.options.map((option, idx) => {
                    const isSelected = answers[currentIndex] === idx;
                    const isCorrect = idx === currentQuestion.correct;
                    const isWrong = isSelected && !isCorrect;
                    const showResult = answers[currentIndex] !== null;

                    return (
                      <motion.button
                        key={`${currentIndex}-${idx}`}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.08, type: "spring", stiffness: 100 }}
                        disabled={showResult}
                        onClick={() => handleAnswer(idx)}
                        whileHover={!showResult ? { x: 4, backgroundColor: "var(--blue-light)" } : {}}
                        whileTap={!showResult ? { scale: 0.98 } : {}}
                        className={cn(
                          "w-full p-5 rounded-2xl border-2 text-left transition-all flex items-start gap-5 group relative overflow-hidden",
                          !showResult && "border-slate-100 hover:border-blue-400 shadow-sm hover:shadow-md",
                          showResult && isCorrect && "border-emerald-500 bg-emerald-50 shadow-lg shadow-emerald-100",
                          showResult && isWrong && "border-red-500 bg-red-50 shadow-lg shadow-red-100",
                          showResult && !isCorrect && !isWrong && "opacity-40 border-slate-100 grayscale-[0.5]"
                        )}
                      >
                        <div className={cn(
                          "w-10 h-10 rounded-xl flex items-center justify-center font-black shrink-0 transition-all duration-300",
                          !showResult && "bg-slate-50 text-slate-400 group-hover:bg-blue-600 group-hover:text-white group-hover:rotate-6",
                          showResult && isCorrect && "bg-emerald-500 text-white scale-110 rotate-0",
                          showResult && isWrong && "bg-red-500 text-white scale-110 rotate-0"
                        )}>
                          {String.fromCharCode(65 + idx)}
                        </div>
                        <span className={cn(
                          "pt-1.5 font-semibold text-base leading-tight",
                          showResult && isCorrect && "text-emerald-900",
                          showResult && isWrong && "text-red-900",
                          !showResult && "text-slate-700"
                        )}>
                          {option}
                        </span>
                        {showResult && isCorrect && (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="ml-auto shrink-0">
                            <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                          </motion.div>
                        )}
                        {showResult && isWrong && (
                          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="ml-auto shrink-0">
                            <XCircle className="w-6 h-6 text-red-600" />
                          </motion.div>
                        )}
                      </motion.button>
                    );
                  })}
                </CardContent>
              </Card>

              {/* Explanation */}
              <AnimatePresence>
                {showExplanation && (
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-4"
                  >
                    <Card className="bg-blue-600 text-white border-none shadow-lg shadow-blue-200">
                      <CardContent className="p-6 space-y-4">
                        <div className="flex items-center gap-2 border-b border-white/20 pb-3">
                          <Lightbulb className="w-5 h-5" />
                          <span className="font-bold uppercase tracking-widest text-xs">High-Yield Explanation</span>
                        </div>
                        <p className="text-sm leading-relaxed opacity-90">
                          {currentQuestion.exp}
                        </p>
                        <div className="flex flex-col gap-1 pt-2">
                          <span className="text-[10px] font-bold uppercase opacity-60">Reference</span>
                          <span className="text-xs font-medium">{currentQuestion.book} — {currentQuestion.subtopic}</span>
                        </div>
                      </CardContent>
                    </Card>
                    
                    <div className="flex gap-3">
                      {currentIndex > 0 && (
                        <Button
                          variant="outline"
                          onClick={() => {
                            setCurrentIndex(prev => prev - 1);
                            setShowExplanation(answers[currentIndex - 1] !== null);
                          }}
                          className="flex-1 py-6 rounded-xl border-2 border-slate-200 text-slate-600"
                        >
                          <ChevronLeft className="w-5 h-5 mr-2" />
                          Back
                        </Button>
                      )}
                      <Button 
                        onClick={() => {
                          if (currentIndex < questions.length - 1) {
                            setCurrentIndex(prev => prev + 1);
                            setShowExplanation(false);
                          } else {
                            finishQuiz();
                          }
                        }}
                        className={cn(
                          "py-6 rounded-xl font-bold text-lg",
                          currentIndex > 0 ? "flex-[2]" : "w-full"
                        )}
                      >
                        {currentIndex < questions.length - 1 ? "Next Question" : "Finish Session"}
                        <ChevronRight className="w-5 h-5 ml-2" />
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Manual Nav for Timed Mode */}
              {quizConfig.mode === "timed" && answers[currentIndex] !== null && !showExplanation && (
                <div className="flex flex-col gap-3">
                  <Button
                    variant="ghost"
                    onClick={() => setShowExplanation(true)}
                    className="w-full py-4 text-blue-600 hover:bg-blue-50 font-bold text-xs uppercase tracking-widest"
                  >
                    <Lightbulb className="w-4 h-4 mr-2" />
                    Show Explanation
                  </Button>
                  <div className="flex gap-3">
                    {currentIndex > 0 && (
                      <Button
                        variant="outline"
                        onClick={() => {
                          setCurrentIndex(prev => prev - 1);
                          setShowExplanation(false);
                        }}
                        className="flex-1 py-6 rounded-xl border-2 border-slate-200 text-slate-600"
                      >
                        <ChevronLeft className="w-5 h-5 mr-2" />
                        Back
                      </Button>
                    )}
                    <Button 
                      onClick={() => {
                        if (currentIndex < questions.length - 1) {
                          setCurrentIndex(prev => prev + 1);
                        } else {
                          finishQuiz();
                        }
                      }}
                      className={cn(
                        "py-6 rounded-xl font-bold bg-blue-600",
                        currentIndex > 0 ? "flex-[2]" : "w-full"
                      )}
                    >
                      Next Question
                      <ChevronRight className="w-5 h-5 ml-2" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Quit Confirmation Dialog */}
              <Dialog open={showQuitConfirm} onOpenChange={setShowQuitConfirm}>
                <DialogContent className="rounded-3xl max-w-[90vw] sm:max-w-md">
                  <DialogHeader>
                    <DialogTitle className="text-2xl font-serif">Quit Session?</DialogTitle>
                    <DialogDescription className="text-slate-500">
                      Are you sure you want to exit? Your progress in this block will be lost.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-4">
                    <Button 
                      variant="outline" 
                      onClick={() => setShowQuitConfirm(false)}
                      className="rounded-xl py-6 sm:flex-1"
                    >
                      Continue Quiz
                    </Button>
                    <Button 
                      variant="destructive" 
                      onClick={() => {
                        setShowQuitConfirm(false);
                        setScreen("setup");
                      }}
                      className="rounded-xl py-6 sm:flex-1 bg-red-600 hover:bg-red-700"
                    >
                      Quit Session
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {/* Sync Center Dialog */}
              <Dialog open={showSyncCenter} onOpenChange={setShowSyncCenter}>
                <DialogContent className="rounded-3xl max-w-[90vw] sm:max-w-md">
                  <DialogHeader>
                    <div className="flex items-center gap-3 mb-2">
                      <div className="bg-blue-100 p-2 rounded-xl">
                        <RotateCcw className="w-5 h-5 text-blue-600" />
                      </div>
                      <DialogTitle className="text-2xl font-serif">Sync Center</DialogTitle>
                    </div>
                    <DialogDescription className="text-slate-500">
                      Expand your offline database by downloading new high-yield question packs. These are permanently saved to your device for offline use.
                    </DialogDescription>
                  </DialogHeader>
                  
                  <div className="space-y-6 py-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <div className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Built-in</div>
                        <div className="text-xl font-black text-slate-700">{masterDatabase.length} Qs</div>
                      </div>
                      <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100">
                        <div className="text-xs font-black text-blue-400 uppercase tracking-widest mb-1">Downloaded</div>
                        <div className="text-xl font-black text-blue-700">{downloadedQuestions.length} Qs</div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                        <BarChart3 className="w-3 h-3" /> Target Chapter/Topic
                      </label>
                      <ScrollArea className="h-[140px] rounded-2xl border border-slate-100 p-3 bg-slate-50/50">
                        <div className="grid grid-cols-1 gap-2">
                          <Button
                            variant={selectedSyncTopic === "Random" ? "default" : "outline"}
                            size="sm"
                            onClick={() => setSelectedSyncTopic("Random")}
                            className="rounded-xl text-xs h-10 justify-start px-4"
                          >
                            <RefreshCw className="w-3 h-3 mr-2" />
                            Random Mix (All Chapters)
                          </Button>
                          {availableTopics.map(topic => (
                            <Button
                              key={topic}
                              variant={selectedSyncTopic === topic ? "default" : "outline"}
                              size="sm"
                              onClick={() => setSelectedSyncTopic(topic)}
                              className="rounded-xl text-xs h-10 justify-start px-4 truncate"
                            >
                              <div className={cn(
                                "w-2 h-2 rounded-full mr-2",
                                selectedSyncTopic === topic ? "bg-white" : "bg-blue-400"
                              )} />
                              {topic}
                            </Button>
                          ))}
                        </div>
                      </ScrollArea>
                    </div>

                    <div className="space-y-3">
                      <Button 
                        onClick={downloadNewQuestions}
                        disabled={isSyncing || !isOnline}
                        className="w-full py-8 rounded-2xl text-lg font-bold bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-100"
                      >
                        {isSyncing ? (
                          <div className="flex items-center gap-2">
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Syncing {selectedSyncTopic}...
                          </div>
                        ) : (
                          <>
                            <Wifi className="w-5 h-5 mr-2" />
                            Download 20 Qs
                          </>
                        )}
                      </Button>
                      
                      {isSyncing && (
                        <div className="space-y-2 px-1">
                          <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-blue-600">
                            <span>Downloading Pack</span>
                            <span>{Math.round(syncProgress)}%</span>
                          </div>
                          <div className="h-2 w-full bg-blue-50 rounded-full overflow-hidden border border-blue-100">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${syncProgress}%` }}
                              className="h-full bg-blue-600"
                            />
                          </div>
                        </div>
                      )}

                      {!isOnline && (
                        <p className="text-[10px] text-center text-red-500 font-bold uppercase tracking-wider">
                          Connect to internet to download new data
                        </p>
                      )}
                    </div>

                    <Button 
                      variant="ghost" 
                      onClick={clearDownloadedData}
                      disabled={downloadedQuestions.length === 0}
                      className="w-full text-red-500 hover:text-red-600 hover:bg-red-50 rounded-xl"
                    >
                      Clear Downloaded Data
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </motion.div>
          )}

          {screen === "results" && sessionResult && (
            <motion.div
              key="results"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-8 pb-12"
            >
              <div className="text-center space-y-4">
                <div className="relative inline-block">
                  <div className="w-36 h-36 rounded-full border-8 border-blue-50 flex items-center justify-center bg-white shadow-2xl">
                    <div className="text-center">
                      <div className="text-4xl font-black text-blue-600 tracking-tighter">
                        {Math.round((sessionResult.correct / sessionResult.total) * 100)}%
                      </div>
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Accuracy</div>
                    </div>
                  </div>
                  <motion.div 
                    initial={{ scale: 0, rotate: -45 }} 
                    animate={{ scale: 1, rotate: 0 }} 
                    transition={{ delay: 0.5, type: "spring", bounce: 0.6 }}
                    className="absolute -bottom-2 -right-2 bg-gradient-to-br from-yellow-400 to-orange-500 text-white p-3 rounded-2xl shadow-xl shadow-orange-200"
                  >
                    <Trophy className="w-7 h-7" />
                  </motion.div>
                </div>
                <div className="space-y-1">
                  <h2 className="text-4xl font-serif font-bold text-ink">Session Complete!</h2>
                  <div className="flex items-center justify-center gap-2 text-emerald-600 font-bold">
                    <Star className="w-4 h-4 fill-current" />
                    <span>+{sessionResult.xpGained} XP Gained</span>
                  </div>
                </div>

                {/* Level Progress in Results */}
                <div className="max-w-xs mx-auto pt-2">
                  <div className="flex justify-between items-end mb-2">
                    <div className="text-left">
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Current Rank</div>
                      <div className="text-xl font-black text-blue-600">Level {userLevel}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Next Level</div>
                      <div className="text-xs font-bold text-slate-600">{1000 - (totalXP % 1000)} XP to go</div>
                    </div>
                  </div>
                  <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200/50 p-0.5">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${xpProgress}%` }}
                      className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full shadow-[0_0_8px_rgba(37,99,235,0.4)]"
                    />
                  </div>
                </div>
              </div>

              {/* Badges Section */}
              {sessionResult.earnedBadges.length > 0 && (
                <div className="space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
                    <Medal className="w-4 h-4" /> New Achievements
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {sessionResult.earnedBadges.map((badge) => (
                      <motion.div
                        key={badge.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className={cn("flex items-center gap-4 p-4 rounded-2xl border-2 shadow-sm", badge.color)}
                      >
                        <div className="text-3xl">{badge.icon}</div>
                        <div className="flex flex-col">
                          <span className="font-black text-sm uppercase tracking-tight">{badge.name}</span>
                          <span className="text-[10px] opacity-80 font-medium">{badge.description}</span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-4">
                <Card className="bg-emerald-50/50 border-emerald-100 shadow-none rounded-2xl">
                  <CardContent className="p-4 text-center">
                    <div className="text-2xl font-black text-emerald-600">{sessionResult.correct}</div>
                    <div className="text-[10px] font-black text-emerald-700/60 uppercase tracking-widest">Correct</div>
                  </CardContent>
                </Card>
                <Card className="bg-red-50/50 border-red-100 shadow-none rounded-2xl">
                  <CardContent className="p-4 text-center">
                    <div className="text-2xl font-black text-red-600">{sessionResult.total - sessionResult.correct}</div>
                    <div className="text-[10px] font-black text-red-700/60 uppercase tracking-widest">Wrong</div>
                  </CardContent>
                </Card>
                <Card className="bg-orange-50/50 border-orange-100 shadow-none rounded-2xl">
                  <CardContent className="p-4 text-center">
                    <div className="text-2xl font-black text-orange-600">{sessionResult.bestStreak}</div>
                    <div className="text-[10px] font-black text-orange-700/60 uppercase tracking-widest">Best Streak</div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4" /> Mastery Breakdown
                </h3>
                <div className="space-y-4 bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                  {Object.entries(sessionResult.topicPerformance).map(([topic, data]) => {
                    const pct = (data.correct / data.total) * 100;
                    return (
                      <div key={topic} className="space-y-2">
                        <div className="flex justify-between text-sm font-bold">
                          <span className="text-slate-700">{topic}</span>
                          <span className={cn(
                            pct >= 80 ? "text-emerald-600" : pct >= 50 ? "text-orange-600" : "text-red-600"
                          )}>
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="h-2 w-full bg-slate-50 rounded-full overflow-hidden border border-slate-100">
                          <motion.div 
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            className={cn(
                              "h-full transition-all duration-1000",
                              pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-orange-500" : "bg-red-500"
                            )}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-4 pt-4">
                <Button 
                  onClick={() => setScreen("setup")} 
                  className="w-full py-10 rounded-3xl text-xl font-black bg-blue-600 hover:bg-blue-700 shadow-2xl shadow-blue-200 transition-all active:scale-[0.98]"
                >
                  <RotateCcw className="w-6 h-6 mr-3" />
                  NEW CHALLENGE
                </Button>
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setQuestions([...questions].sort(() => Math.random() - 0.5));
                    setAnswers(new Array(questions.length).fill(null));
                    setCurrentIndex(0);
                    setScore(0);
                    setStreak(0);
                    setBestStreak(0);
                    setTimeLeft(quizConfig.timerMinutes * 60);
                    setShowExplanation(false);
                    setScreen("quiz");
                  }}
                  className="w-full py-8 rounded-3xl text-lg font-bold border-2 border-slate-200 hover:bg-slate-50 transition-all"
                >
                  RETRY BLOCK
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <footer className="max-w-2xl mx-auto p-8 text-center border-t border-slate-100">
        <div className="space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
            Application created by
          </p>
          <p className="text-sm font-serif font-bold text-slate-600">
            Abdul Samad Jamali
          </p>
          <div className="flex justify-center gap-4 pt-4 opacity-30 grayscale pointer-events-none">
            <ShieldCheck className="w-4 h-4" />
            <Medal className="w-4 h-4" />
            <Trophy className="w-4 h-4" />
          </div>
        </div>
      </footer>
    </div>
  );
}
