
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Plus, 
  CheckCircle2, 
  Circle, 
  Clock, 
  Trash2, 
  Zap, 
  Calendar,
  LayoutDashboard,
  BrainCircuit,
  Bell, 
  Timer,
  Play,
  Pause,
  Activity,
  Edit3,
  Check,
  Search,
  ChevronUp,
  ChevronDown,
  ChevronsUp,
  RefreshCcw,
  Trash,
  Trophy,
  Flame,
  Target
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Task, DailyStats, GeminiInsight, ActivityLog } from './types';
import { getTaskInsights } from './services/geminiService';

const COLORS = ['#6366f1', '#e2e8f0'];

const RECURRENCE_OPTIONS: { value: Task['recurrence']; label: string }[] = [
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

      if (task.recurrence && task.recurrence !== 'none') {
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
    } else {
      setInsight(null);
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
    localStorage.setItem('daily_tasks', JSON.stringify(tasks));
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
  }, [tasks, focusedTaskId, stats, activityLog, defaultReminder]);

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
    if (confirm("Delete this task?")) {
      setTasks(prev => prev.filter(t => t.id !== id));
      if (focusedTaskId === id) setFocusedTaskId(null);
    }
  };

  const toggleFocus = (id: string) => {
    setFocusedTaskId(prev => prev === id ? null : id);
  };

  const clearAllTasks = () => {
    if (confirm("Are you sure you want to clear all tasks for today?")) {
      setTasks([]);
      setFocusedTaskId(null);
    }
  };

  const archiveCompleted = () => {
    setTasks(prev => prev.filter(t => !t.completed));
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col selection:bg-indigo-100 selection:text-indigo-900">
      {/* Top Global Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-1.5 bg-slate-200 z-[60]">
        <div 
          className="h-full bg-gradient-to-r from-indigo-500 to-indigo-700 transition-all duration-1000 ease-in-out" 
          style={{ width: `${stats.percentage}%` }}
        />
      </div>

      <header className="bg-white border-b sticky top-1.5 z-30 px-4 py-4 md:px-8 shadow-sm backdrop-blur-md bg-white/80">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="bg-indigo-600 p-2 rounded-xl shadow-lg shadow-indigo-200"><Zap className="text-white w-5 h-5" /></div>
              <h1 className="text-xl font-black tracking-tight text-slate-900">DailyTask<span className="text-indigo-600">Pro</span></h1>
            </div>
            {nextTaskInfo && (
              <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-100 rounded-lg animate-in fade-in slide-in-from-left-4">
                <Timer className="w-4 h-4 text-amber-600" />
                <span className="text-xs font-bold text-amber-700">Up next: {nextTaskInfo.task.title} in {nextTaskInfo.timeString}</span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end">
              <span className="text-[10px] text-slate-400 uppercase font-black tracking-widest">Global Status</span>
              <span className="text-xl font-black text-indigo-600">{stats.percentage}%</span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full p-4 md:p-8 space-y-8">
        {isAiLoading ? (
          <div className="bg-white border border-slate-100 p-6 rounded-3xl h-[100px] flex items-center gap-6 shadow-sm">
            <div className="w-12 h-12 bg-slate-100 rounded-2xl animate-pulse"></div>
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-slate-100 rounded w-1/3 animate-pulse"></div>
              <div className="h-3 bg-slate-100 rounded w-1/4 animate-pulse"></div>
            </div>
          </div>
        ) : insight && (
          <div className="bg-slate-900 text-white p-7 rounded-3xl shadow-2xl flex flex-col md:flex-row items-center gap-6 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-all group-hover:scale-110"><BrainCircuit className="w-48 h-48" /></div>
            <div className="bg-indigo-600/20 p-4 rounded-2xl backdrop-blur-sm border border-indigo-500/30"><BrainCircuit className="w-8 h-8 text-indigo-400" /></div>
            <div className="flex-1 text-center md:text-left relative z-10">
              <h3 className="text-lg font-bold mb-1 tracking-tight">{insight.message}</h3>
              <p className="text-slate-400 text-sm font-medium">{insight.encouragement}</p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-white/5 rounded-full border border-white/10">
                <Flame className="w-4 h-4 text-orange-500" />
                <span className="text-xs font-black uppercase tracking-widest text-slate-300">Peak Performance</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-6">
            <section className="bg-white p-7 rounded-3xl shadow-sm border border-slate-100 hover:shadow-xl transition-all duration-300">
              <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2"><Target className="w-4 h-4 text-indigo-500" /> Efficiency Metric</h2>
              <div className="h-52 w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    {/* Fixed Error: Moved 'cornerRadius' from Cell to Pie, as Cell does not support it. */}
                    <Pie data={chartData} cx="50%" cy="50%" innerRadius={70} outerRadius={90} paddingAngle={8} dataKey="value" stroke="none" cornerRadius={40}>
                      {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-4xl font-black text-slate-800 tracking-tighter">{stats.percentage}%</span>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Achieved</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 mt-8">
                <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100/50">
                  <p className="text-[10px] text-indigo-600 font-black uppercase tracking-widest mb-1">Time Logged</p>
                  <p className="text-xl font-black text-indigo-900">{formatTime(stats.totalElapsedSeconds)}</p>
                </div>
                <div className="p-4 bg-slate-50/50 rounded-2xl border border-slate-100">
                  <p className="text-[10px] text-slate-600 font-black uppercase tracking-widest mb-1">Items</p>
                  <p className="text-xl font-black text-slate-900">{stats.completedTasks}/{stats.totalTasks}</p>
                </div>
              </div>
            </section>

            <section className="bg-white p-7 rounded-3xl shadow-sm border border-slate-100 hover:shadow-xl transition-all duration-300">
              <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-6 flex items-center gap-2"><Plus className="w-4 h-4 text-indigo-500" /> New Agenda</h2>
              <form onSubmit={addTask} className="space-y-4">
                <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Action item title..." className="w-full px-5 py-3 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-4 focus:ring-indigo-50 focus:border-indigo-500 outline-none transition-all text-sm font-bold" />
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase mb-1.5 ml-1 block">Start At</label>
                    <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:border-indigo-500 transition-colors" />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-slate-400 uppercase mb-1.5 ml-1 block">Expected Time</label>
                    <select value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:border-indigo-500 transition-colors">
                      <option value="15">15 Minutes</option>
                      <option value="30">30 Minutes</option>
                      <option value="60">1 Hour</option>
                      <option value="120">2 Hours</option>
                      <option value="240">4 Hours</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold">
                    {CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                  <select value={priority} onChange={(e) => setPriority(e.target.value as Task['priority'])} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold">
                    {PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <select value={recurrence} onChange={(e) => setRecurrence(e.target.value as Task['recurrence'])} className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold">
                    {RECURRENCE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                  </select>
                  <select 
                    value={defaultReminder} 
                    onChange={(e) => setDefaultReminder(Number(e.target.value))}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold"
                  >
                    <option value="0">Silent</option>
                    <option value="10">10m Warning</option>
                    <option value="30">30m Warning</option>
                  </select>
                </div>

                <button type="submit" className="w-full py-4 bg-indigo-600 text-white font-black rounded-2xl shadow-xl shadow-indigo-100 hover:bg-indigo-700 hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-3 group">
                  <Plus className="w-5 h-5 group-hover:rotate-180 transition-transform duration-500" /> 
                  <span className="uppercase tracking-widest text-xs">Finalize Task</span>
                </button>
              </form>
            </section>

            <div className="flex flex-col gap-3">
              <button onClick={archiveCompleted} className="flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-indigo-600 transition-colors bg-white py-3 rounded-2xl border border-slate-100 shadow-sm">
                <RefreshCcw className="w-3.5 h-3.5" /> Purge Completed
              </button>
              <button onClick={clearAllTasks} className="flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-red-500 transition-colors py-2">
                <Trash className="w-3.5 h-3.5" /> Clear Daily Data
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-3"><Calendar className="w-6 h-6 text-indigo-600" /> Focus Agenda</h2>
              <div className="flex items-center gap-3">
                <div className="relative group">
                  <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                  <input type="text" placeholder="Filter agenda..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-11 pr-5 py-2.5 bg-white border border-slate-200 rounded-2xl text-sm font-bold w-48 md:w-64 focus:outline-none focus:ring-4 focus:ring-indigo-50 transition-all shadow-sm" />
                </div>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="px-5 py-2.5 bg-white border border-slate-200 rounded-2xl text-[11px] font-black uppercase tracking-widest focus:outline-none focus:ring-4 focus:ring-indigo-50 transition-all shadow-sm">
                  <option value="time">By Time</option>
                  <option value="priority">Priority</option>
                  <option value="alphabetical">A-Z</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              {filteredTasks.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-200 rounded-[40px] p-20 text-center text-slate-400">
                  <div className="bg-slate-50 w-24 h-24 rounded-[32px] flex items-center justify-center mx-auto mb-6 rotate-12 group-hover:rotate-0 transition-transform">
                    <Zap className="w-10 h-10 text-slate-200" />
                  </div>
                  <p className="font-black uppercase tracking-widest text-xs">Agenda Exhausted</p>
                  <p className="text-sm font-medium mt-1">Start your day by adding your first action item.</p>
                </div>
              ) : filteredTasks.map((task) => {
                const progress = getTaskProgress(task);
                const isFocused = focusedTaskId === task.id;
                const theme = CATEGORY_THEMES[task.category] || CATEGORY_THEMES['Other'];
                const priorityTheme = PRIORITY_THEMES[task.priority];
                const PriorityIcon = priorityTheme.icon;

                return (
                  <div key={task.id} className={`group bg-white p-6 rounded-[32px] border transition-all flex items-center gap-5 border-l-8 ${theme.border} ${task.completed ? 'opacity-50 grayscale' : ''} ${isFocused ? 'ring-4 ring-indigo-50 shadow-2xl scale-[1.02] border-indigo-500' : 'shadow-sm hover:shadow-xl hover:-translate-y-1'} relative overflow-hidden animate-in fade-in slide-in-from-bottom-2`}>
                    <div className="flex flex-col items-center gap-2">
                      <button onClick={() => toggleTask(task.id)} className="transition-all active:scale-90 hover:scale-125">
                        {task.completed ? <CheckCircle2 className="w-9 h-9 text-emerald-500" /> : <Circle className="w-9 h-9 text-slate-200 group-hover:text-indigo-200 transition-colors" />}
                      </button>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-3 truncate">
                          <h4 className={`text-xl font-black tracking-tight truncate ${task.completed ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{task.title}</h4>
                          {task.reminderMinutes > 0 && (
                            <span className="flex items-center text-indigo-400">
                              <Bell className="w-4 h-4 animate-bounce" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                           <span className="text-[11px] font-black text-slate-400 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-100 uppercase tracking-widest tabular-nums">
                             {formatTime(task.elapsedSeconds)} / {formatTime(task.durationMinutes * 60)}
                           </span>
                           <button onClick={() => deleteTask(task.id)} className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl opacity-0 group-hover:opacity-100 transition-all"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-[10px] font-black uppercase tracking-widest mb-4">
                        <span className={`px-3 py-1 rounded-full ${theme.badge}`}>{task.category}</span>
                        <span className={`px-3 py-1 rounded-full border ${priorityTheme.badge} flex items-center gap-1`}><PriorityIcon className="w-3.5 h-3.5" />{task.priority}</span>
                        <span className="flex items-center gap-2 text-slate-500 bg-slate-50 px-3 py-1 rounded-full border border-slate-100"><Clock className="w-3.5 h-3.5" />{task.startTime}</span>
                        
                        {!task.completed && (
                          <button 
                            onClick={() => toggleFocus(task.id)}
                            className={`flex items-center gap-3 px-6 py-2 rounded-full transition-all active:scale-95 ml-auto border shadow-sm ${
                              isFocused 
                                ? 'bg-orange-100 text-orange-700 border-orange-200' 
                                : 'bg-slate-900 text-white border-slate-900 hover:bg-indigo-600 hover:border-indigo-600'
                            }`}
                          >
                            {isFocused ? <><Pause className="w-4 h-4 fill-current" /> Pause Focus</> : <><Play className="w-4 h-4 fill-current" /> Initialize Session</>}
                          </button>
                        )}
                      </div>

                      <div className="w-full h-3 bg-slate-50 rounded-full overflow-hidden relative border border-slate-100">
                        <div 
                          className={`h-full transition-all duration-1000 ease-out shadow-inner ${task.completed ? 'bg-emerald-500' : isFocused ? 'bg-indigo-600' : 'bg-slate-300'}`} 
                          style={{ width: `${progress}%` }} 
                        />
                      </div>
                    </div>

                    <div className="hidden md:flex flex-col items-end min-w-[70px]">
                       <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest">Velocity</span>
                       <span className="text-lg font-black text-slate-900 leading-none">{progress}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <section className="bg-white p-8 md:p-10 rounded-[48px] shadow-sm border border-slate-100">
          <div className="flex items-center gap-4 mb-10">
            <div className="bg-indigo-50 p-3 rounded-[20px]"><Activity className="w-7 h-7 text-indigo-600" /></div>
            <div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Daily Allocation Map</h2>
              <p className="text-sm font-medium text-slate-400">Review your activity distribution across the 24-hour cycle.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {timelineSlots.map(({ hour, hourLabel, occupyingTasks }) => {
              const isOccupied = occupyingTasks.length > 0;
              const logValue = getActivityLogValue(hour);
              const isCurrentHour = currentTime.getHours() === hour;

              return (
                <div 
                  key={hour} 
                  className={`p-5 rounded-[28px] border transition-all duration-300 flex flex-col min-h-[140px] group ${
                    isOccupied 
                    ? 'bg-slate-50 border-slate-100 opacity-80' 
                    : isCurrentHour 
                      ? 'bg-indigo-50 border-indigo-200 ring-4 ring-indigo-50 shadow-inner' 
                      : 'bg-white border-slate-100 hover:border-indigo-200 hover:shadow-xl'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className={`text-[10px] font-black uppercase tracking-widest ${isCurrentHour ? 'text-indigo-600' : 'text-slate-400'}`}>
                      {hourLabel} {isCurrentHour && '• Now'}
                    </span>
                    {isOccupied && (
                      <div className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded-lg text-[8px] font-black uppercase tracking-widest">
                        Scheduled
                      </div>
                    )}
                  </div>

                  {isOccupied ? (
                    <div className="space-y-2 flex-1 flex flex-col justify-center">
                      {occupyingTasks.map(t => (
                        <div key={t.id} className="text-xs font-bold text-slate-600 flex items-center gap-2 leading-tight">
                          <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                          <span className="truncate">{t.title}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="relative flex-1 flex flex-col">
                      <textarea
                        value={logValue}
                        onChange={(e) => updateActivityLog(hour, e.target.value)}
                        placeholder="Log manual activity..."
                        className="w-full bg-transparent text-sm font-semibold text-slate-700 placeholder-slate-300 border-none outline-none resize-none flex-1 leading-snug"
                      />
                      <Edit3 className="w-3.5 h-3.5 absolute bottom-0 right-0 text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white p-8 md:p-10 rounded-[48px] shadow-sm border border-slate-100">
          <div className="flex items-center gap-4 mb-10">
            <div className="bg-emerald-50 p-3 rounded-[20px]"><Trophy className="w-7 h-7 text-emerald-600" /></div>
            <div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight">Performance Archive</h2>
              <p className="text-sm font-medium text-slate-400">Historical velocity tracking over the last 40 active cycles.</p>
            </div>
          </div>
          <div className="overflow-hidden border border-slate-100 rounded-[32px] bg-white">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Snapshot</th>
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest">Efficiency</th>
                  <th className="px-8 py-5 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {performanceHistory.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-8 py-16 text-center text-slate-400 font-bold italic">Archive is currently empty.</td>
                  </tr>
                ) : performanceHistory.map((record) => (
                  <tr key={record.date} className="hover:bg-slate-50 transition-colors group">
                    <td className="px-8 py-5 font-bold text-slate-700 text-sm tracking-tight">{record.date}</td>
                    <td className="px-8 py-5 text-sm font-black text-slate-900">{record.percentage}%</td>
                    <td className="px-8 py-5 text-right">
                      <div className="w-full max-w-[240px] ml-auto h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/50">
                        <div className="h-full bg-emerald-500 transition-all duration-1000 group-hover:bg-indigo-600" style={{ width: `${record.percentage}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="bg-white border-t p-10 text-center mt-auto">
        <div className="flex flex-col items-center justify-center gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-slate-100 p-2 rounded-xl"><Zap className="w-5 h-5 text-slate-400" /></div>
            <span className="font-black text-slate-800 uppercase tracking-[0.2em] text-sm">DailyTask Pro</span>
          </div>
          <p className="text-slate-400 text-xs font-bold tracking-tight">&copy; {new Date().getFullYear()} • Focus, Flow, and Accomplish.</p>
        </div>
      </footer>

      <style>{`
        .animate-in { animation: animate-in 0.6s cubic-bezier(0.16, 1, 0.3, 1); }
        @keyframes animate-in { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }
        ::-webkit-scrollbar { width: 10px; }
        ::-webkit-scrollbar-track { background: #f8fafc; }
        ::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 20px; border: 3px solid #f8fafc; }
        ::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
      `}</style>
    </div>
  );
};

export default App;
