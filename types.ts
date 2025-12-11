export interface Room {
  id: string;
  name: string;
  capacity: number;
  isFaculty: boolean;
}

export interface Course {
  code: string;
  instructor: string;
  department: string;
  enrollment: number;
  cohort: string; // "1", "2", "3", "4"
}

export interface Exam {
  id: string;
  courseCode: string;
  instructor: string;
  enrollment: number;
  cohort: string;
  fixedSlotId?: string; // If manually fixed
  duration: number; // usually 120 mins
}

export interface TimeSlot {
  id: string;
  day: string;
  time: string; // "08:30", "11:00", etc.
  order: number; // For sorting
}

export interface Assignment {
  examId: string;
  slotId: string;
  roomId: string;
}

export interface ScheduleResult {
  assignments: Assignment[];
  unassigned: string[]; // Exam IDs
  conflicts: string[]; // Descriptions
  stats: {
    totalExams: number;
    assignedCount: number;
    roomUtilization: number;
  };
}

export enum AppStatus {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  READY_TO_SCHEDULE = 'READY_TO_SCHEDULE',
  SCHEDULING = 'SCHEDULING',
  COMPLETED = 'COMPLETED',
}
