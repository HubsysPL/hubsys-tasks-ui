import { useState } from 'react';
import { Task, Project, TaskStatus, STATUS_META, STATUS_ORDER } from '../types';
import { TaskCard } from './TaskCard';

interface Props {
  tasks: Task[];
  projects: Project[];
  onMove: (id: string, status: TaskStatus) => void;
  onOpen: (task: Task) => void;
}

export function KanbanBoard({ tasks, projects, onMove, onOpen }: Props) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<TaskStatus | null>(null);

  function handleDragStart(e: React.DragEvent, task: Task) {
    setDragId(task.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', task.id);
  }

  function handleDragEnd() {
    setDragId(null);
    setDragOver(null);
  }

  function handleDragOver(e: React.DragEvent, status: TaskStatus) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOver !== status) setDragOver(status);
  }

  function handleDragLeave(status: TaskStatus) {
    if (dragOver === status) setDragOver(null);
  }

  function handleDrop(e: React.DragEvent, status: TaskStatus) {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || dragId;
    setDragOver(null);
    setDragId(null);
    if (id && STATUS_ORDER.includes(status)) {
      onMove(id, status);
    }
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      {STATUS_ORDER.map(status => {
        const meta = STATUS_META[status];
        const colTasks = tasks.filter(t => t.status === status);
        const isOver = dragOver === status;
        return (
          <div
            key={status}
            onDragOver={(e) => handleDragOver(e, status)}
            onDragLeave={() => handleDragLeave(status)}
            onDrop={(e) => handleDrop(e, status)}
            className={`col transition-colors ${isOver ? 'bg-blue-50 border-blue-300 ring-2 ring-blue-300/40' : ''}`}
          >
            <div className="col-header">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${meta.dot}`} />
                <h2 className={`text-sm font-black uppercase tracking-wider ${meta.color}`}>{meta.label}</h2>
              </div>
              <span className="badge bg-slate-100 text-slate-600">{colTasks.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-[200px]">
              {colTasks.map(task => (
                <TaskCard
                  key={task.id}
                  task={task}
                  projects={projects}
                  onClick={() => onOpen(task)}
                  isDragging={dragId === task.id}
                  onDragStart={(e) => handleDragStart(e, task)}
                  onDragEnd={handleDragEnd}
                />
              ))}
              {colTasks.length === 0 && (
                <div className="text-center py-8 text-xs text-slate-400 italic">Brak zadań</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
