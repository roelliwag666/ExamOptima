import React, { useState, useEffect, useCallback } from 'react';
import { Room, Exam, TimeSlot, ScheduleResult, AppStatus } from './types';
import { generateTimeSlots, runSchedulingAlgorithm } from './utils/scheduler';
import { analyzeScheduleWithAI } from './services/gemini';
import { 
  CalendarDays, 
  Upload, 
  Settings, 
  BarChart3, 
  AlertCircle, 
  CheckCircle,
  FileSpreadsheet,
  BrainCircuit,
  LayoutDashboard
} from 'lucide-react';

// --- Sample Data ---
const SAMPLE_ROOMS: Room[] = [
  { id: 'r1', name: 'Hall A', capacity: 300, isFaculty: true },
  { id: 'r2', name: 'Room 101', capacity: 90, isFaculty: true },
  { id: 'r3', name: 'Room 102', capacity: 90, isFaculty: true },
  { id: 'r4', name: 'Lab 1', capacity: 60, isFaculty: true },
  { id: 'r5', name: 'Auditorium', capacity: 500, isFaculty: false }, // Not faculty owned
];

const SAMPLE_EXAMS: Exam[] = [
  { id: 'e1', courseCode: 'CS101', instructor: 'Dr. Smith', enrollment: 80, cohort: '1', duration: 120 },
  { id: 'e2', courseCode: 'CS102', instructor: 'Prof. Johnson', enrollment: 85, cohort: '1', duration: 120 },
  { id: 'e3', courseCode: 'CS201', instructor: 'Dr. Lee', enrollment: 60, cohort: '2', duration: 120 },
  { id: 'e4', courseCode: 'MATH101', instructor: 'Dr. Brown', enrollment: 200, cohort: '1', duration: 120 },
  { id: 'e5', courseCode: 'ENG301', instructor: 'Prof. Davis', enrollment: 40, cohort: '3', duration: 120 },
  { id: 'e6', courseCode: 'PHYS202', instructor: 'Dr. Wilson', enrollment: 55, cohort: '2', duration: 120 },
  { id: 'e7', courseCode: 'CHEM101', instructor: 'Dr. Taylor', enrollment: 150, cohort: '1', duration: 120 },
  { id: 'e8', courseCode: 'CS401', instructor: 'Dr. Smith', enrollment: 30, cohort: '4', duration: 120 }, // Instructor conflict potential with e1
];

// --- Components ---

const SidebarItem = ({ icon: Icon, label, active, onClick }: { icon: any, label: string, active: boolean, onClick: () => void }) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors ${
      active 
        ? 'bg-blue-50 text-blue-700 border-r-4 border-blue-600' 
        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
    }`}
  >
    <Icon size={20} />
    {label}
  </button>
);

const FileUploadZone = ({ title, onUpload, description }: { title: string, onUpload: () => void, description: string }) => (
  <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 flex flex-col items-center justify-center bg-white hover:bg-gray-50 transition-colors">
    <FileSpreadsheet className="h-10 w-10 text-gray-400 mb-3" />
    <h3 className="text-sm font-medium text-gray-900">{title}</h3>
    <p className="text-xs text-gray-500 mt-1 text-center mb-4">{description}</p>
    <button 
      onClick={onUpload}
      className="px-4 py-2 bg-white border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
    >
      Select File
    </button>
  </div>
);

const ScheduleTable = ({ slots, assignments, rooms, exams }: { slots: TimeSlot[], assignments: any[], rooms: Room[], exams: Exam[] }) => {
  return (
    <div className="overflow-x-auto border rounded-lg shadow-sm">
      <table className="min-w-full divide-y divide-gray-200 bg-white">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Slot</th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Assignments</th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {slots.map(slot => {
            const slotAssignments = assignments.filter(a => a.slotId === slot.id);
            return (
              <tr key={slot.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 w-48">
                  <div className="flex flex-col">
                    <span className="font-bold text-blue-600">{slot.day}</span>
                    <span className="text-gray-500">{slot.time}</span>
                  </div>
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  {slotAssignments.length === 0 ? (
                    <span className="text-gray-400 italic">Free</span>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {slotAssignments.map(assign => {
                        const exam = exams.find(e => e.id === assign.examId);
                        const room = rooms.find(r => r.id === assign.roomId);
                        return (
                          <div key={assign.examId} className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded border border-blue-200 shadow-sm flex flex-col">
                            <span className="font-bold">{exam?.courseCode}</span>
                            <span>{room?.name}</span>
                            <span className="text-[10px] text-blue-600">Instr: {exam?.instructor}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'data' | 'schedule' | 'reports'>('dashboard');
  const [status, setStatus] = useState<AppStatus>(AppStatus.IDLE);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [slots] = useState<TimeSlot[]>(generateTimeSlots());
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Load sample data for demonstration
  const loadSampleData = () => {
    setRooms(SAMPLE_ROOMS);
    setExams(SAMPLE_EXAMS);
    setStatus(AppStatus.READY_TO_SCHEDULE);
    setActiveTab('dashboard');
  };

  const handleGenerateSchedule = () => {
    setStatus(AppStatus.SCHEDULING);
    // Simulate delay for "Calculation"
    setTimeout(() => {
      const res = runSchedulingAlgorithm(exams, rooms, slots);
      setResult(res);
      setStatus(AppStatus.COMPLETED);
      setActiveTab('schedule');
    }, 1500);
  };

  const handleAiAnalysis = async () => {
    if (!result) return;
    setIsAnalyzing(true);
    const analysis = await analyzeScheduleWithAI(result, exams, slots);
    setAiAnalysis(analysis);
    setIsAnalyzing(false);
  };

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <div className="w-64 bg-white border-r border-gray-200 flex flex-col shadow-sm z-10">
        <div className="p-6 border-b border-gray-100">
          <h1 className="text-xl font-bold text-blue-700 flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6" />
            ExamOptima
          </h1>
          <p className="text-xs text-gray-500 mt-1">Faculty Scheduler</p>
        </div>
        
        <nav className="flex-1 py-6 space-y-1">
          <SidebarItem 
            icon={LayoutDashboard} 
            label="Dashboard" 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')} 
          />
          <SidebarItem 
            icon={Upload} 
            label="Data Import" 
            active={activeTab === 'data'} 
            onClick={() => setActiveTab('data')} 
          />
          <SidebarItem 
            icon={CalendarDays} 
            label="Schedule View" 
            active={activeTab === 'schedule'} 
            onClick={() => setActiveTab('schedule')} 
          />
          <SidebarItem 
            icon={BarChart3} 
            label="Analysis & Reports" 
            active={activeTab === 'reports'} 
            onClick={() => setActiveTab('reports')} 
          />
        </nav>

        <div className="p-4 border-t border-gray-100">
          <div className="bg-blue-50 rounded-lg p-4">
            <h4 className="text-sm font-semibold text-blue-800 mb-1">Status</h4>
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${status === AppStatus.COMPLETED ? 'bg-green-500' : 'bg-yellow-500'}`}></span>
              <span className="text-xs text-blue-600 capitalize">{status.replace(/_/g, ' ').toLowerCase()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-auto">
        <header className="bg-white border-b border-gray-200 px-8 py-5 flex justify-between items-center sticky top-0 z-10">
          <h2 className="text-2xl font-bold text-gray-800">
            {activeTab === 'dashboard' && 'System Dashboard'}
            {activeTab === 'data' && 'Data Import'}
            {activeTab === 'schedule' && 'Generated Timetable'}
            {activeTab === 'reports' && 'Reports & Analytics'}
          </h2>
          <div className="flex gap-3">
             {status === AppStatus.READY_TO_SCHEDULE && (
                <button 
                  onClick={handleGenerateSchedule}
                  className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition shadow-sm font-medium"
                >
                  Run Auto-Scheduler
                </button>
             )}
             {status === AppStatus.COMPLETED && activeTab !== 'schedule' && (
               <button 
               onClick={() => setActiveTab('schedule')}
               className="text-blue-600 bg-blue-50 px-4 py-2 rounded-md hover:bg-blue-100 transition font-medium"
             >
               View Schedule
             </button>
             )}
          </div>
        </header>

        <main className="p-8">
          {/* Dashboard Tab */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
               <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <h3 className="text-gray-500 text-sm font-medium uppercase">Total Courses</h3>
                    <p className="text-3xl font-bold text-gray-900 mt-2">{exams.length}</p>
                    <p className="text-xs text-green-600 mt-1 flex items-center">
                      <CheckCircle size={12} className="mr-1"/> Ready for processing
                    </p>
                  </div>
                  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <h3 className="text-gray-500 text-sm font-medium uppercase">Faculty Rooms</h3>
                    <p className="text-3xl font-bold text-gray-900 mt-2">{rooms.filter(r => r.isFaculty).length}</p>
                    <p className="text-xs text-gray-500 mt-1">Total Capacity: {rooms.filter(r => r.isFaculty).reduce((acc, r) => acc + Math.floor(r.capacity/3), 0)} seats</p>
                  </div>
                  <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <h3 className="text-gray-500 text-sm font-medium uppercase">Schedule Status</h3>
                    <p className="text-3xl font-bold text-gray-900 mt-2">
                      {result ? `${result.stats.assignedCount}/${result.stats.totalExams}` : 'Not Generated'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Exams assigned</p>
                  </div>
               </div>

               {exams.length === 0 && (
                 <div className="bg-blue-50 border border-blue-200 rounded-xl p-8 text-center">
                   <h3 className="text-lg font-bold text-blue-900 mb-2">Welcome to ExamOptima</h3>
                   <p className="text-blue-700 mb-6 max-w-lg mx-auto">
                     To get started, please upload your course and room data, or load our sample dataset to see the system in action.
                   </p>
                   <button 
                    onClick={loadSampleData}
                    className="bg-blue-600 text-white px-6 py-3 rounded-lg font-medium shadow-md hover:bg-blue-700 transition"
                   >
                     Load Sample Dataset
                   </button>
                 </div>
               )}

               {result && (
                 <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                   <div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                     <h3 className="font-bold text-gray-800">Recent Activity</h3>
                   </div>
                   <div className="p-6">
                     <div className="flex items-start gap-4">
                       <div className="bg-green-100 p-2 rounded-full text-green-600">
                         <CheckCircle size={24} />
                       </div>
                       <div>
                         <h4 className="font-medium text-gray-900">Schedule Generated Successfully</h4>
                         <p className="text-sm text-gray-500 mt-1">
                           The algorithm placed {result.stats.assignedCount} exams. {result.unassigned.length} conflicts detected.
                         </p>
                         <button 
                          onClick={() => setActiveTab('reports')}
                          className="mt-3 text-sm text-blue-600 font-medium hover:underline"
                        >
                          View full report
                         </button>
                       </div>
                     </div>
                   </div>
                 </div>
               )}
            </div>
          )}

          {/* Data Tab */}
          {activeTab === 'data' && (
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-lg font-bold text-gray-800">Data Import</h3>
                  <button onClick={loadSampleData} className="text-sm text-blue-600 hover:underline">
                    Use Sample Data
                  </button>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FileUploadZone 
                    title="Course Timetable (Excel)" 
                    description="Upload .xlsx file containing course codes, instructors, and assigned rooms."
                    onUpload={loadSampleData}
                  />
                  <FileUploadZone 
                    title="Candidate List (Excel)" 
                    description="Upload student enrollment numbers and special requests."
                    onUpload={loadSampleData}
                  />
                </div>
              </div>

              {exams.length > 0 && (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                  <h3 className="text-lg font-bold text-gray-800 mb-4">Loaded Data Preview</h3>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead>
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Code</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Instructor</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Size</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cohort</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {exams.map(e => (
                          <tr key={e.id}>
                            <td className="px-3 py-2 text-sm text-gray-900 font-medium">{e.courseCode}</td>
                            <td className="px-3 py-2 text-sm text-gray-500">{e.instructor}</td>
                            <td className="px-3 py-2 text-sm text-gray-500">{e.enrollment}</td>
                            <td className="px-3 py-2 text-sm text-gray-500">Yr {e.cohort}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Schedule Tab */}
          {activeTab === 'schedule' && (
            <div className="space-y-6">
              {!result ? (
                <div className="text-center py-20 bg-white rounded-xl border border-dashed border-gray-300">
                  <CalendarDays className="mx-auto h-12 w-12 text-gray-300 mb-4" />
                  <h3 className="text-lg font-medium text-gray-900">No Schedule Generated Yet</h3>
                  <p className="text-gray-500 mb-6">Import data and run the scheduler to see the timetable.</p>
                  <button 
                    onClick={() => setActiveTab('data')}
                    className="text-blue-600 hover:text-blue-800 font-medium"
                  >
                    Go to Data Import &rarr;
                  </button>
                </div>
              ) : (
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                   <div className="flex justify-between items-center mb-6">
                      <h3 className="text-lg font-bold text-gray-800">Final Exam Schedule</h3>
                      <button className="bg-gray-100 text-gray-700 px-3 py-1 rounded-md text-sm hover:bg-gray-200">
                        Download CSV
                      </button>
                   </div>
                   <ScheduleTable 
                    slots={slots} 
                    assignments={result.assignments} 
                    rooms={rooms}
                    exams={exams} 
                   />
                </div>
              )}
            </div>
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && (
             <div className="space-y-6">
               {!result ? (
                 <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 text-center">
                   <p className="text-gray-500">Please run the scheduling algorithm first.</p>
                 </div>
               ) : (
                 <>
                  {/* Conflict Report */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="bg-red-50 px-6 py-4 border-b border-red-100 flex items-center gap-2">
                       <AlertCircle className="text-red-600 h-5 w-5" />
                       <h3 className="font-bold text-red-800">Conflict Report ({result.conflicts.length})</h3>
                    </div>
                    <div className="p-6">
                      {result.conflicts.length === 0 ? (
                        <p className="text-green-600 flex items-center gap-2">
                          <CheckCircle size={16} /> No conflicts detected!
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {result.conflicts.map((c, i) => (
                            <li key={i} className="text-sm text-red-600 bg-red-50 p-2 rounded border border-red-100">
                              {c}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* AI Analysis Section */}
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                    <div className="bg-indigo-50 px-6 py-4 border-b border-indigo-100 flex justify-between items-center">
                       <div className="flex items-center gap-2">
                         <BrainCircuit className="text-indigo-600 h-5 w-5" />
                         <h3 className="font-bold text-indigo-900">AI Schedule Optimization Analysis</h3>
                       </div>
                       <button 
                        onClick={handleAiAnalysis}
                        disabled={isAnalyzing}
                        className="text-xs bg-indigo-600 text-white px-3 py-1.5 rounded hover:bg-indigo-700 disabled:opacity-50"
                       >
                         {isAnalyzing ? 'Analyzing...' : 'Generate Analysis'}
                       </button>
                    </div>
                    <div className="p-6 text-sm text-gray-700 leading-relaxed whitespace-pre-wrap font-sans">
                      {aiAnalysis ? (
                        <div className="prose prose-indigo max-w-none">
                          {/* Primitive markdown rendering for demo */}
                          {aiAnalysis.split('\n').map((line, i) => (
                             <p key={i} className={line.startsWith('#') ? 'font-bold text-lg text-indigo-900 mt-4' : 'mb-2'}>
                               {line.replace(/#/g, '')}
                             </p>
                          ))}
                        </div>
                      ) : (
                        <div className="text-center py-8 text-gray-400 italic">
                           Click "Generate Analysis" to get insights from Gemini AI.
                        </div>
                      )}
                    </div>
                  </div>
                 </>
               )}
             </div>
          )}
        </main>
      </div>
    </div>
  );
}
