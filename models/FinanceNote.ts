import mongoose, { Schema, models } from "mongoose";

export interface IFinanceNote {
  _id: string;
  date: Date;
  title: string;
  kind: "expense" | "income" | "note";
  amount: number;
  notes?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const financeNoteSchema = new Schema<IFinanceNote>(
  {
    date: { type: Date, required: true, index: true },
    title: { type: String, required: true, trim: true },
    kind: {
      type: String,
      enum: ["expense", "income", "note"],
      required: true,
    },
    // LKR. Always 0 for plain notes.
    amount: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: "" },
    createdBy: { type: String, required: true },
  },
  { timestamps: true },
);

const FinanceNote =
  models.FinanceNote ||
  mongoose.model<IFinanceNote>("FinanceNote", financeNoteSchema);

export default FinanceNote;
