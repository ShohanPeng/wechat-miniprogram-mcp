export interface OperationEvent {
  timestamp: number;
  tool: string;
  sessionId?: string;
  payload: Record<string, unknown>;
}

export class OperationLog {
  private readonly events: OperationEvent[] = [];
  private recording = false;

  append(event: OperationEvent): void {
    if (this.recording) {
      this.events.push(event);
    }
  }

  list(): OperationEvent[] {
    return [...this.events];
  }

  replace(events: OperationEvent[]): void {
    this.clear();
    this.events.push(...events);
  }

  appendMany(events: OperationEvent[]): void {
    this.events.push(...events);
  }

  clear(): void {
    this.events.length = 0;
  }

  start(clearBeforeStart = true): void {
    if (clearBeforeStart) {
      this.clear();
    }
    this.recording = true;
  }

  stop(): OperationEvent[] {
    this.recording = false;
    return this.list();
  }

  isRecording(): boolean {
    return this.recording;
  }
}
