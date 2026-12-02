import mongoose, { Schema, models } from "mongoose";

export interface IMeetResult {
  _id: string;
  meetName: string;
  meetYear: string;
  gender: "male" | "female";
  eventName: string;
  // 0 means no place was recorded (for example DQ or DNS).
  rank: number;
  swimmerName: string;
  time: string;
  notes?: string;
  // Rows of one import share an id, so a re-import can replace the old rows.
  importId: string;
  createdBy: string;
}

const meetResultSchema = new Schema<IMeetResult>(
  {
    meetName: { type: String, required: true },
    meetYear: { type: String, required: true },
    gender: { type: String, enum: ["male", "female"], required: true },
    eventName: { type: String, required: true },
    rank: { type: Number, default: 0 },
    swimmerName: { type: String, required: true },
    time: { type: String, default: "" },
    notes: { type: String, default: "" },
    importId: { type: String, required: true },
    createdBy: { type: String, required: true },
  },
  { timestamps: true },
);

meetResultSchema.index({ meetName: 1, meetYear: 1 });

const MeetResult =
  models.MeetResult ||
  mongoose.model<IMeetResult>("MeetResult", meetResultSchema);

export default MeetResult;
