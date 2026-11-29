import mongoose, { Schema, Document } from 'mongoose';
import type { SectionDerivationStatus, ChainStatsView, ClauseOutcome } from '@thearchitect/shared';

/**
 * SectionDerivation — THE-847: Ableitungslauf je Norm-Abschnitt.
 * Hält fest, was der letzte Chain-Lauf ergab (Quoten, Klausel-Ergebnisse) und
 * wie der Mensch entschied (bestätigt, keine Pflicht, alles verworfen).
 */
export interface ISectionDerivation extends Document {
  projectId: mongoose.Types.ObjectId;
  normId: string;
  sectionEId: string;
  status: SectionDerivationStatus;
  engine: 'chain';
  stats: ChainStatsView;
  clauseOutcomes: ClauseOutcome[];
  requirementIds: mongoose.Types.ObjectId[];
  derivedBy: mongoose.Types.ObjectId;
  derivedAt: Date;
  confirmedAt?: Date;
  decidedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const STATUS_ENUM: SectionDerivationStatus[] = [
  'preview_open',
  'confirmed',
  'no_obligation_confirmed',
  'all_rejected',
];

const sectionDerivationSchema = new Schema<ISectionDerivation>(
  {
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true },
    normId: { type: String, required: true, trim: true },
    sectionEId: { type: String, required: true, trim: true },
    status: { type: String, enum: STATUS_ENUM, required: true },
    engine: { type: String, enum: ['chain'], default: 'chain', required: true },
    stats: { type: Schema.Types.Mixed, required: true },
    clauseOutcomes: { type: [{ type: Schema.Types.Mixed }], default: [] },
    requirementIds: { type: [Schema.Types.ObjectId], default: [] },
    derivedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    derivedAt: { type: Date, required: true },
    confirmedAt: { type: Date },
    decidedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

sectionDerivationSchema.index({ projectId: 1, normId: 1, sectionEId: 1 }, { unique: true });

export const SectionDerivation = mongoose.model<ISectionDerivation>(
  'SectionDerivation',
  sectionDerivationSchema,
);
