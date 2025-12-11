import { Assignment, Exam, Room, ScheduleResult, TimeSlot } from '../types';

/**
 * Generates standard exam time slots for a week
 */
export const generateTimeSlots = (): TimeSlot[] => {
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const times = ['08:30', '11:00', '14:00', '16:30'];
  const slots: TimeSlot[] = [];
  let counter = 0;

  days.forEach(day => {
    times.forEach(time => {
      slots.push({
        id: `${day}-${time}`,
        day,
        time,
        order: counter++
      });
    });
  });
  return slots;
};

/**
 * Main Heuristic Scheduling Algorithm (Greedy Approach)
 * Mirrors the Python requirement: Fixed first, then Largest First, Earliest Valid Slot.
 */
export const runSchedulingAlgorithm = (
  exams: Exam[],
  rooms: Room[],
  slots: TimeSlot[]
): ScheduleResult => {
  // 1. Filter Rooms: Only Faculty rooms are usable
  // Requirement: Exam capacity = 1/3 of actual capacity
  const availableRooms = rooms.filter(r => r.isFaculty).map(r => ({
    ...r,
    examCapacity: Math.floor(r.capacity / 3)
  }));

  const assignments: Assignment[] = [];
  const unassigned: string[] = [];
  const conflicts: string[] = [];

  // Data structures for fast constraint checking
  // SlotID -> Set of RoomIDs used
  const roomUsage = new Map<string, Set<string>>();
  // SlotID -> Set of Instructors busy
  const instructorUsage = new Map<string, Set<string>>();
  // SlotID -> Set of Cohorts busy (1st year, 2nd year, etc)
  const cohortUsage = new Map<string, Set<string>>();

  // Helper to initialize maps
  slots.forEach(s => {
    roomUsage.set(s.id, new Set());
    instructorUsage.set(s.id, new Set());
    cohortUsage.set(s.id, new Set());
  });

  const isSlotValid = (exam: Exam, slotId: string, roomId: string) => {
    const slotRooms = roomUsage.get(slotId)!;
    const slotInstructors = instructorUsage.get(slotId)!;
    const slotCohorts = cohortUsage.get(slotId)!;

    // Constraint 1: Room overlap
    if (slotRooms.has(roomId)) return false;

    // Constraint 2: Instructor overlap
    if (slotInstructors.has(exam.instructor)) return false;

    // Constraint 3: Cohort overlap (1st-4th year cannot have overlapping exams)
    if (slotCohorts.has(exam.cohort)) return false;

    return true;
  };

  const assign = (exam: Exam, slotId: string, roomId: string) => {
    assignments.push({ examId: exam.id, slotId, roomId });
    roomUsage.get(slotId)!.add(roomId);
    instructorUsage.get(slotId)!.add(exam.instructor);
    cohortUsage.get(slotId)!.add(exam.cohort);
  };

  // 2. Sort Exams
  // Strategy: Fixed exams first, then by enrollment (Descending) - "Largest First" heuristic
  const sortedExams = [...exams].sort((a, b) => {
    if (a.fixedSlotId && !b.fixedSlotId) return -1;
    if (!a.fixedSlotId && b.fixedSlotId) return 1;
    return b.enrollment - a.enrollment;
  });

  // 3. Assignment Loop
  for (const exam of sortedExams) {
    let assigned = false;

    // Filter valid rooms for this exam (Capacity check)
    const validRooms = availableRooms.filter(r => r.examCapacity >= exam.enrollment);
    // Sort rooms by capacity ascending (Best Fit) to save large rooms for large classes
    validRooms.sort((a, b) => a.examCapacity - b.examCapacity);

    if (validRooms.length === 0) {
      unassigned.push(exam.id);
      conflicts.push(`Exam ${exam.courseCode}: No faculty room large enough (Needs ${exam.enrollment}, Max ${Math.max(...availableRooms.map(r => r.examCapacity)) || 0})`);
      continue;
    }

    // A. Handle Fixed Exams
    if (exam.fixedSlotId) {
      // Must use this slot
      const targetSlot = slots.find(s => s.id === exam.fixedSlotId);
      if (!targetSlot) {
        unassigned.push(exam.id);
        conflicts.push(`Exam ${exam.courseCode}: Fixed slot ${exam.fixedSlotId} not found.`);
        continue;
      }

      // Find a room in this specific slot
      let foundRoom = false;
      for (const room of validRooms) {
        if (isSlotValid(exam, targetSlot.id, room.id)) {
          assign(exam, targetSlot.id, room.id);
          foundRoom = true;
          break;
        }
      }

      if (foundRoom) {
        assigned = true;
      } else {
        unassigned.push(exam.id);
        conflicts.push(`Exam ${exam.courseCode}: Fixed slot ${exam.fixedSlotId} has no valid room or conflict exists.`);
      }
    } else {
      // B. Handle Flexible Exams (Greedy: Earliest Valid Slot)
      // Iterate through slots (already chronologically ordered)
      for (const slot of slots) {
        // Try to find a room
        for (const room of validRooms) {
          if (isSlotValid(exam, slot.id, room.id)) {
            assign(exam, slot.id, room.id);
            assigned = true;
            break;
          }
        }
        if (assigned) break;
      }

      if (!assigned) {
        unassigned.push(exam.id);
        conflicts.push(`Exam ${exam.courseCode}: Could not find any valid slot/room combination.`);
      }
    }
  }

  // Calculate stats
  const totalSeats = availableRooms.reduce((acc, r) => acc + r.examCapacity, 0);
  // Simplified metric
  const roomUtilization = Math.round((assignments.length / (availableRooms.length * slots.length)) * 100);

  return {
    assignments,
    unassigned,
    conflicts,
    stats: {
      totalExams: exams.length,
      assignedCount: assignments.length,
      roomUtilization
    }
  };
};
