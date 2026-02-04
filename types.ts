
export interface Task {
  id: string;
  title: string;
  description: string;
  startTime: string; // HH:mm format
  durationMinutes: number;
  elapsedSeconds: number; // Actual time spent working
  lastTickTimestamp?: number; // Used to calculate time if site was closed
  reminderMinutes: number; 
  category: string;
  priority: 'High' | 'Medium' | 'Low';
  recurrence: 'none' | 'daily' | 'weekly' | 'monthly';
  completed: boolean;
  lastCompletedAt?: number; 
  createdAt: number;
}

export interface ActivityLog {
  [hourKey: string]: string; // Key format: "YYYY-MM-DD_H" (e.g., "2023-10-27_14")
}

export interface DailyStats {
  totalTasks: number;
  completedTasks: number;
  percentage: number;
  totalEstimatedMinutes: number;
  completedMinutes: number;
  totalElapsedSeconds: number;
}

export interface GeminiInsight {
  message: string;
  encouragement: string;
}
