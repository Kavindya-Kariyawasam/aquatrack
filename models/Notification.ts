import mongoose, { Schema, models } from "mongoose";

// One document per recipient, so each person has their own read state.
export interface INotification {
  _id: string;
  userId: string;
  title: string;
  message: string;
  link?: string;
  readAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, default: "" },
    link: { type: String, default: "" },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ userId: 1, createdAt: -1 });

const Notification =
  models.Notification ||
  mongoose.model<INotification>("Notification", notificationSchema);

export default Notification;
