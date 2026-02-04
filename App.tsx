
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  Plus, 
  CheckCircle2, 
  Circle, 
  Clock, 
  Trash2, 
  Zap, 
  Trophy,
  Calendar,
  LayoutDashboard,
  BrainCircuit,
  Save,
  X,
  Bell, 
  BellOff, 
  AlertCircle,
  Tag,
  Repeat,
  Search,
  RotateCcw,
  Timer,
  Play,
  Pause,
  Square,
  CheckSquare,
  MinusSquare,
  CheckCircle,
  Lock,
  ArrowRight,
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  ArrowUpDown,
  History,
  TrendingUp,
  BarChart3,
  Coffee,
  Activity,
  Edit3,
  Check,
  Settings
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Task, DailyStats, GeminiInsight, ActivityLog } from './types';
import { getTaskInsights } from './services/geminiService';

const COLORS = ['#6366f1', '#e2e8f0'];

const RECURRENCE_OPTIONS = [
  { value: 'none', label: 'One-time' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const CATEGORIES = ['Personal', 'Work', 'Health', 'Education', 'Social', 'Other'];
const PRIORITIES: Task['priority'][] = ['High', 'Medium', 'Low'];

const CATEGORY_THEMES: Record<string, { badge: string; border: string; accent: string; light: string }> = {
  'Personal': { badge: 'bg-blue-100 text-blue-700', border: 'border-l-blue-500', accent: 'text-blue-600', light: 'bg-blue-50' },
  'Work': { badge: 'bg-purple-100 text-purple-700', border: 'border-l-purple-500', accent: 'text-purple-600', light: 'bg-purple-50' },
  'Health': { badge: 'bg-green-100 text-green-700', border: 'border-l-green-500', accent: 'text-green-600', light: 'bg-green-50' },
  'Education': { badge: 'bg-amber-100 text-amber-700', border: 'border-l-amber-500', accent: 'text-amber-600', light: 'bg-amber-50' },
  'Social': { badge: 'bg-pink-100 text-pink-700', border: 'border-l-pink-500', accent: 'text-pink-600', light: 'bg-pink-50' },
  'Other': { badge: 'bg-slate-200 text-slate-700', border: 'border-l-slate-400', accent: 'text-slate-500', light: 'bg-slate-50' }
};

const PRIORITY_THEMES: Record<Task['priority'], { badge: string; icon: any }> = {
  'High': { badge: 'bg-red-50 text-red-600 border-red-100', icon: ChevronsUp },
  'Medium': { badge: 'bg-amber-50 text-amber-600 border-amber-100', icon: ChevronUp },
  'Low': { badge: 'bg-slate-50 text-slate-500 border-slate-100', icon: ChevronDown }
};

interface HistoryRecord {
  date: string;
  percentage: number;
  completed: number;
  total: number;
}

const App: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => localStorage.getItem('daily_auth') === 'true');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLog>(() => {
    const saved = localStorage.getItem('daily_activity_log');
    return saved ? JSON.parse(saved) : {};
  });

  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [duration, setDuration] = useState('30');
  const [category, setCategory] = useState('Personal');
  const [priority, setPriority] = useState<Task['priority']>('Medium');
  const [recurrence, setRecurrence] = useState<Task['recurrence']>('none');
  const [defaultReminder, setDefaultReminder] = useState<number>(() => Number(localStorage.getItem('daily_default_reminder') || 10));
  
  const [insight, setInsight] = useState<GeminiInsight | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'time' | 'priority' | 'alphabetical' | 'creation'>('time');
  
  const [performanceHistory, setPerformanceHistory] = useState<HistoryRecord[]>(() => {
    const saved = localStorage.getItem('daily_history');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(() => localStorage.getItem('daily_focused_task'));
  const [currentTime, setCurrentTime] = useState(new Date());

  const formatTime = (totalSeconds: number) => {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getTaskProgress = useCallback((task: Task) => {
    if (task.completed) return 100;
    const targetSeconds = task.durationMinutes * 60;
    const progress = Math.min(100, Math.round((task.elapsedSeconds / targetSeconds) * 100));
    return progress;
  }, []);

  const stats: DailyStats = useMemo(() => {
    const total = tasks.length;
    const completedCount = tasks.filter(t => t.completed).length;
    const totalPercentageSum = tasks.reduce((acc, t) => acc + getTaskProgress(t), 0);
    const averagePercentage = total === 0 ? 0 : Math.round(totalPercentageSum / total);

    return {
      totalTasks: total,
      completedTasks: completedCount,
      percentage: averagePercentage,
      totalEstimatedMinutes: tasks.reduce((acc, t) => acc + t.durationMinutes, 0),
      completedMinutes: Math.floor(tasks.reduce((acc, t) => acc + t.elapsedSeconds, 0) / 60),
      totalElapsedSeconds: tasks.reduce((acc, t) => acc + t.elapsedSeconds, 0)
    };
  }, [tasks, getTaskProgress]);

  const chartData = useMemo(() => [
    { name: 'Completed', value: stats.percentage },
    { name: 'Remaining', value: Math.max(0, 100 - stats.percentage) },
  ], [stats.percentage]);

  const filteredTasks = useMemo(() => {
    let result = [...tasks].filter(task => 
      task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      task.category.toLowerCase().includes(searchQuery.toLowerCase())
    );

    if (sortBy === 'time') {
      result.sort((a, b) => a.startTime.localeCompare(b.startTime));
    } else if (sortBy === 'priority') {
      const priorityMap = { 'High': 3, 'Medium': 2, 'Low': 1 };
      result.sort((a, b) => priorityMap[b.priority] - priorityMap[a.priority]);
    } else if (sortBy === 'alphabetical') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'creation') {
      result.sort((a, b) => b.createdAt - a.createdAt);
    }

    return result;
  }, [tasks, searchQuery, sortBy]);

  const nextTaskInfo = useMemo(() => {
    const nowHours = currentTime.getHours();
    const nowMinutes = currentTime.getMinutes();
    const nowTotalMinutes = nowHours * 60 + nowMinutes;

    const upcomingTasks = tasks
      .filter(t => !t.completed)
      .map(t => {
        const [h, m] = t.startTime.split(':').map(Number);
        return { ...t, startMinutes: h * 60 + m };
      })
      .filter(t => t.startMinutes > nowTotalMinutes)
      .sort((a, b) => a.startMinutes - b.startMinutes);

    if (upcomingTasks.length === 0) return null;

    const next = upcomingTasks[0];
    const diff = next.startMinutes - nowTotalMinutes;
    const h = Math.floor(diff / 60);
    const m = diff % 60;

    return {
      timeString: h > 0 ? `${h}h ${m}m` : `${m}m`,
      task: next
    };
  }, [tasks, currentTime]);

  // Generate 24-hour timeline slots
  const timelineSlots = useMemo(() => {
    const slots = [];
    for (let i = 0; i < 24; i++) {
      const hourStr = i.toString().padStart(2, '0') + ':00';
      const occupyingTasks = tasks.filter(t => {
        const [h, m] = t.startTime.split(':').map(Number);
        const taskStart = h;
        const taskEnd = h + (t.durationMinutes / 60);
        return i >= taskStart && i < taskEnd;
      });
      slots.push({ hour: i, hourLabel: hourStr, occupyingTasks });
    }
    return slots;
  }, [tasks]);

  const updateActivityLog = (hour: number, value: string) => {
    const dateKey = new Date().toISOString().split('T')[0];
    const logKey = `${dateKey}_${hour}`;
    setActivityLog(prev => ({ ...prev, [logKey]: value }));
  };

  const getActivityLogValue = (hour: number) => {
    const dateKey = new Date().toISOString().split('T')[0];
    const logKey = `${dateKey}_${hour}`;
    return activityLog[logKey] || '';
  };

  useEffect(() => {
    const saved = localStorage.getItem('daily_tasks');
    let loadedTasks: Task[] = saved ? JSON.parse(saved) : [];
    const todayStr = new Date().toDateString();
    
    loadedTasks = loadedTasks.map(task => {
      if (!task.priority) task.priority = 'Medium';
      if (task.elapsedSeconds === undefined) task.elapsedSeconds = 0;

      if (task.recurrence !== 'none') {
        const lastReset = task.lastCompletedAt ? new Date(task.lastCompletedAt).toDateString() : null;
        if (lastReset !== todayStr && task.completed) {
          return { ...task, completed: false, elapsedSeconds: 0 };
        }
      }
      return task;
    });

    setTasks(loadedTasks);
  }, []);

  useEffect(() => {
    if (tasks.length > 0) {
      const fetchInsight = async () => {
        setIsAiLoading(true);
        const newInsight = await getTaskInsights(tasks);
        setInsight(newInsight);
        setIsAiLoading(false);
      };
      fetchInsight();
    }
  }, [stats.completedTasks, tasks.length]);

  useEffect(() => {
    if (!focusedTaskId) return;

    const interval = setInterval(() => {
      setTasks(prev => prev.map(t => {
        if (t.id === focusedTaskId && !t.completed) {
          const newElapsed = t.elapsedSeconds + 1;
          return { ...t, elapsedSeconds: newElapsed };
        }
        return t;
      }));
    }, 1000);

    return () => clearInterval(interval);
  }, [focusedTaskId]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      localStorage.setItem('daily_tasks', JSON.stringify(tasks));
      localStorage.setItem('daily_auth', 'true');
      localStorage.setItem('daily_focused_task', focusedTaskId || '');
      localStorage.setItem('daily_activity_log', JSON.stringify(activityLog));
      localStorage.setItem('daily_default_reminder', defaultReminder.toString());
      
      const todayStr = new Date().toLocaleDateString();
      setPerformanceHistory(prev => {
        const existingIndex = prev.findIndex(r => r.date === todayStr);
        const newRecord = { 
          date: todayStr, 
          percentage: stats.percentage, 
          completed: stats.completedTasks, 
          total: stats.totalTasks 
        };
        let newHistory = [...prev];
        if (existingIndex >= 0) newHistory[existingIndex] = newRecord;
        else newHistory = [newRecord, ...prev].slice(0, 40);
        localStorage.setItem('daily_history', JSON.stringify(newHistory));
        return newHistory;
      });
    }
  }, [tasks, focusedTaskId, stats, isAuthenticated, activityLog, defaultReminder]);

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const newTask: Task = {
      id: Math.random().toString(36).substr(2, 9),
      title: title.trim(),
      description: '',
      startTime,
      durationMinutes: parseInt(duration),
      elapsedSeconds: 0,
      reminderMinutes: defaultReminder,
      category,
      priority,
      recurrence,
      completed: false,
      createdAt: Date.now()
    };
    setTasks(prev => [...prev, newTask].sort((a, b) => a.startTime.localeCompare(b.startTime)));
    setTitle('');
  };

  const toggleTask = (id: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id === id) {
        const isCompleting = !t.completed;
        if (isCompleting && focusedTaskId === id) setFocusedTaskId(null);
        return { 
          ...t, 
          completed: isCompleting, 
          lastCompletedAt: isCompleting ? Date.now() : t.lastCompletedAt,
          elapsedSeconds: isCompleting ? t.durationMinutes * 60 : t.elapsedSeconds 
        };
      }
      return t;
    }));
  };

  const deleteTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
    if (focusedTaskId === id) setFocusedTaskId(null);
  };

  const toggleFocus = (id: string) => {
    setFocusedTaskId(prev => prev === id ? null : id);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput === 'ayeshakhalil') {
      setIsAuthenticated(true);
      localStorage.setItem('daily_auth', 'true');
    } else {
      setLoginError(true);
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    localStorage.setItem('daily_auth', 'false');
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 overflow-hidden">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl p-10 animate-in fade-in zoom-in-95">
          <div className="flex flex-col items-center mb-8">
            <div className="bg-indigo-600 p-3 rounded-2xl mb-4 shadow-lg shadow-indigo-200"><Zap className="text-white w-8 h-8" /></div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Khalil Ahmad<span className="text-indigo-600">Pro</span></h1>
          </div>
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2"><Lock className="w-3 h-3" /> Password</label>
              <input type="password" value={passwordInput} onChange={(e) => setPasswordInput(e.target.value)} className={`w-full px-5 py-4 bg-slate-50 border rounded-2xl outline-none transition-all ${loginError ? 'border-red-500' : 'border-slate-200 focus:border-indigo-500'}`} placeholder="Enter password..." />
              {loginError && <p className="text-xs font-bold text-red-500">Incorrect password.</p>}
            </div>
            <button type="submit" className="w-full py-4 bg-indigo-600 text-white font-bold rounded-2xl shadow-xl hover:bg-indigo-700 transition-all">Sign In</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b sticky top-0 z-30 px-4 py-4 md:px-8 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="bg-indigo-600 p-2 rounded-lg"><Zap className="text-white w-5 h-5" /></div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">DailyTask<span className="text-indigo-600">Pro</span></h1>
            </div>
            {nextTaskInfo && (
              <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-100 rounded-lg">
                <Timer className="w-4 h-4 text-amber-600" />
                <span className="text-xs font-bold text-amber-700">Next task in {nextTaskInfo.timeString}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-4">
            <button onClick={handleLogout} className="p-2 text-slate-400 hover:text-slate-600" title="Logout"><Lock className="w-5 h-5" /></button>
            <div className="hidden md:flex flex-col items-end">
              <span className="text-xs text-slate-500 uppercase font-bold tracking-wider">Overall Progress</span>
              <span className="text-lg font-bold text-indigo-600">{stats.percentage}%</span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full p-4 md:p-8 space-y-8">
        {/* Gemini Insight Banner */}
        {isAiLoading ? (
          <div className="bg-slate-200 animate-pulse p-6 rounded-3xl h-[100px] flex items-center gap-6">
            <div className="w-12 h-12 bg-slate-300 rounded-2xl"></div>
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-slate-300 rounded w-1/2"></div>
              <div className="h-3 bg-slate-300 rounded w-1/4"></div>
            </div>
          </div>
        ) : insight && (
          <div className="bg-indigo-600 text-white p-6 rounded-3xl shadow-lg shadow-indigo-100 flex flex-col md:flex-row items-center gap-6 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform"><BrainCircuit className="w-32 h-32" /></div>
            <div className="bg-white/20 p-4 rounded-2xl"><BrainCircuit className="w-8 h-8 text-white" /></div>
            <div className="flex-1 text-center md:text-left relative z-10">
              <h3 className="text-lg font-bold mb-1">{insight.message}</h3>
              <p className="text-indigo-100 text-sm font-medium">{insight.encouragement}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Sidebar / Stats */}
          <div className="lg:col-span-4 space-y-6">
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><LayoutDashboard className="w-4 h-4" /> Today's Stats</h2>
              <div className="h-48 w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chartData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                      {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-3xl font-bold text-slate-800">{stats.percentage}%</span>
                  <span className="text-xs text-slate-400">Total Work</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-6">
                <div className="p-3 bg-indigo-50 rounded-xl">
                  <p className="text-xs text-indigo-600 font-medium mb-1">Time Spent</p>
                  <p className="text-xl font-bold text-indigo-900">{formatTime(stats.totalElapsedSeconds)}</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl">
                  <p className="text-xs text-slate-600 font-medium mb-1">Completed</p>
                  <p className="text-xl font-bold text-slate-900">{stats.completedTasks}/{stats.totalTasks}</p>
                </div>
              </div>
            </section>

            <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
              <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2"><Plus className="w-4 h-4" /> New Task</h2>
              <form onSubmit={addTask} className="space-y-4">
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task name..." className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500" />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold text-slate-500 mb-1 block">Start Time</label>
                    <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full px-4 py-2 bg-slate-50 border rounded-lg" />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 mb-1 block">Duration</label>
                    <select value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full px-4 py-2 bg-slate-50 border rounded-lg">
                      <option value="30">0.5h</option>
                      <option value="60">1h</option>
                      <option value="120">2h</option>
                      <option value="180">3h</option>
                      <option value="300">5h</option>
                      <option value="480">8h</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-4 py-2 bg-slate-50 border rounded-lg">
                    {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                  <select value={priority} onChange={(e) => setPriority(e.target.value as Task['priority'])} className="w-full px-4 py-2 bg-slate-50 border rounded-lg">
                    {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                
                {/* Default Reminder Setting */}
                <div className="pt-2 border-t border-slate-50">
                   <label className="text-xs font-bold text-slate-500 mb-2 flex items-center gap-2">
                     <Bell className="w-3 h-3" /> Default Reminder (mins before)
                   </label>
                   <select 
                     value={defaultReminder} 
                     onChange={(e) => setDefaultReminder(Number(e.target.value))}
                     className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                   >
                     <option value="0">None</option>
                     <option value="5">5 minutes</option>
                     <option value="10">10 minutes</option>
                     <option value="15">15 minutes</option>
                     <option value="30">30 minutes</option>
                     <option value="60">1 hour</option>
                   </select>
                </div>

                <button type="submit" className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl shadow-md hover:bg-indigo-700 transition-all flex items-center justify-center gap-2">
                  <Plus className="w-5 h-5" /> Add Task
                </button>
              </form>
            </section>
          </div>

          {/* Task List */}
          <div className="lg:col-span-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-3"><Calendar className="w-6 h-6 text-indigo-600" /> Working Session</h2>
              <div className="flex items-center gap-3">
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="px-4 py-1.5 bg-white border border-slate-200 rounded-full text-xs font-bold">
                  <option value="time">Sort by Time</option>
                  <option value="priority">Sort by Priority</option>
                  <option value="alphabetical">Sort A-Z</option>
                  <option value="creation">Sort by Newest</option>
                </select>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="text" placeholder="Search tasks..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9 pr-4 py-1.5 bg-white border rounded-full text-sm w-48 md:w-64" />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {filteredTasks.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center text-slate-400">
                  No tasks found for the search or current schedule.
                </div>
              ) : filteredTasks.map((task) => {
                const progress = getTaskProgress(task);
                const isFocused = focusedTaskId === task.id;
                const theme = CATEGORY_THEMES[task.category] || CATEGORY_THEMES['Other'];
                const priorityTheme = PRIORITY_THEMES[task.priority];
                const PriorityIcon = priorityTheme.icon;

                return (
                  <div key={task.id} className={`group bg-white p-5 rounded-2xl border transition-all flex items-center gap-4 border-l-4 ${theme.border} ${task.completed ? 'opacity-80' : ''} ${isFocused ? 'ring-2 ring-indigo-400 shadow-xl' : ''} relative`}>
                    <div className="flex flex-col items-center gap-2">
                      <button onClick={() => toggleTask(task.id)} className="transition-transform active:scale-90">
                        {task.completed ? <CheckCircle2 className="w-8 h-8 text-indigo-600" /> : <Circle className="w-8 h-8 text-slate-300" />}
                      </button>
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <h4 className={`text-lg font-bold ${task.completed ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{task.title}</h4>
                          {/* Wrap Bell icon in a span to use the title attribute for a tooltip, as Lucide icons don't support title prop directly in some environments */}
                          {task.reminderMinutes > 0 && (
                            <span title={`Reminder: ${task.reminderMinutes}m before`} className="flex items-center">
                              <Bell className="w-3.5 h-3.5 text-indigo-400" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                           <span className="text-xs font-mono font-bold text-slate-500 bg-slate-50 px-2 py-1 rounded border">
                             {formatTime(task.elapsedSeconds)} / {formatTime(task.durationMinutes * 60)}
                           </span>
                           <button onClick={() => deleteTask(task.id)} className="p-1.5 text-slate-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[10px] font-black uppercase tracking-widest mb-3">
                        <span className={`px-2 py-0.5 rounded ${theme.badge}`}>{task.category}</span>
                        <span className={`px-2 py-0.5 rounded border ${priorityTheme.badge} flex items-center gap-1`}><PriorityIcon className="w-3 h-3" />{task.priority}</span>
                        <span className="flex items-center gap-1 text-slate-400"><Clock className="w-3 h-3" />{task.startTime}</span>
                        
                        {!task.completed && (
                          <button 
                            onClick={() => toggleFocus(task.id)}
                            className={`flex items-center gap-2 px-4 py-1.5 rounded-full transition-all active:scale-95 ml-auto border shadow-sm ${
                              isFocused 
                                ? 'bg-amber-100 text-amber-700 border-amber-200' 
                                : 'bg-indigo-600 text-white border-indigo-600'
                            }`}
                          >
                            {isFocused ? <><Pause className="w-3 h-3 fill-current" /> Take Break</> : <><Play className="w-3 h-3 fill-current" /> Work Now</>}
                          </button>
                        )}
                      </div>

                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2 relative">
                        <div 
                          className={`h-full transition-all duration-1000 ease-out ${task.completed ? 'bg-emerald-500' : 'bg-indigo-500'} ${isFocused ? 'animate-pulse' : ''}`} 
                          style={{ width: `${progress}%` }} 
                        />
                      </div>
                    </div>

                    <div className="hidden md:flex flex-col items-end min-w-[80px]">
                       <span className="text-[10px] font-black text-slate-400 uppercase">Progress</span>
                       <span className="text-sm font-black text-slate-800">{progress}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* 24-HOUR ACTIVITY LOG SECTION */}
        <section className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 animate-in fade-in slide-in-from-bottom-4 duration-700">
          <div className="flex items-center gap-3 mb-8">
            <div className="bg-indigo-50 p-2 rounded-xl"><Activity className="w-6 h-6 text-indigo-600" /></div>
            <div>
              <h2 className="text-xl font-bold text-slate-800">24-Hour Time Log</h2>
              <p className="text-sm text-slate-400">Track activities in slots not occupied by tasks</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {timelineSlots.map(({ hour, hourLabel, occupyingTasks }) => {
              const isOccupied = occupyingTasks.length > 0;
              const logValue = getActivityLogValue(hour);
              const isCurrentHour = currentTime.getHours() === hour;

              return (
                <div 
                  key={hour} 
                  className={`p-4 rounded-2xl border transition-all ${
                    isOccupied 
                    ? 'bg-slate-50 border-slate-100' 
                    : isCurrentHour 
                      ? 'bg-indigo-50 border-indigo-200 ring-1 ring-indigo-100 shadow-sm' 
                      : 'bg-white border-slate-100 hover:border-slate-200 shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-black uppercase tracking-widest ${isCurrentHour ? 'text-indigo-600' : 'text-slate-400'}`}>
                      {hourLabel} {isCurrentHour && '• NOW'}
                    </span>
                    {isOccupied && (
                      <div className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[9px] font-black uppercase">
                        Scheduled
                      </div>
                    )}
                  </div>

                  {isOccupied ? (
                    <div className="space-y-1 min-h-[40px]">
                      {occupyingTasks.map(t => (
                        <div key={t.id} className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
                          <Check className="w-3 h-3 text-emerald-500 flex-shrink-0" />
                          <span className="truncate">{t.title}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="relative group min-h-[40px]">
                      <textarea
                        value={logValue}
                        onChange={(e) => updateActivityLog(hour, e.target.value)}
                        placeholder="Log activity..."
                        className="w-full bg-transparent text-sm font-medium text-slate-700 placeholder-slate-300 border-none outline-none resize-none h-auto min-h-[40px] leading-snug"
                        rows={2}
                      />
                      <Edit3 className="w-3 h-3 absolute bottom-0 right-0 text-slate-200 opacity-0 group-hover:opacity-100" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* History Table */}
        <section className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <div className="bg-emerald-50 p-2 rounded-xl"><History className="w-6 h-6 text-emerald-600" /></div>
              <h2 className="text-xl font-bold text-slate-800">40-Day Progress History</h2>
            </div>
          </div>
          <div className="overflow-hidden border border-slate-100 rounded-2xl">
            <table className="w-full text-left">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Date</th>
                  <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest">Total Work done</th>
                  <th className="px-6 py-4 text-xs font-black text-slate-400 uppercase tracking-widest text-right">Visual progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {performanceHistory.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-8 text-center text-slate-400">No history records yet.</td>
                  </tr>
                ) : performanceHistory.map((record) => (
                  <tr key={record.date} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 font-bold text-slate-700">{record.date}</td>
                    <td className="px-6 py-4 text-sm font-black text-slate-900">{record.percentage}%</td>
                    <td className="px-6 py-4 text-right">
                      <div className="w-full max-w-[200px] ml-auto h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 transition-all" style={{ width: `${record.percentage}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t p-6 text-center text-slate-400 text-sm mt-auto">
        <p className="font-medium">&copy; {new Date().getFullYear()} DailyTask Pro • Focus & Flow</p>
      </footer>

      <style>{`
        .animate-pulse { animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: .5; } }
        .animate-in { animation: animate-in 0.4s ease-out; }
        @keyframes animate-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>
    </div>
  );
};

export default App;
