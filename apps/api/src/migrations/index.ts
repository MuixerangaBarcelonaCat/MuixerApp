import { MigrationInterface } from 'typeorm';
import { InitialSchema1748600000000 } from './1748600000000-InitialSchema';
import { AddUpdatedAtToRengles1749106300000 } from './1749106300000-AddUpdatedAtToRengles';
import { AddUpdatedAtToMissingTables1749106400000 } from './1749106400000-AddUpdatedAtToMissingTables';
import { AddPersonInstanceUniqueConstraint1749106500000 } from './1749106500000-AddPersonInstanceUniqueConstraint';
import { RemoveFigureFamily1780982679300 } from './1780982679300-RemoveFigureFamily';
import { RestoreProjectionColumnsAndReferenceElements1781000000000 } from './1781000000000-RestoreProjectionColumnsAndReferenceElements';
import { DropSourceVariantOrder1781100000000 } from './1781100000000-DropSourceVariantOrder';
import { AddAdHocInstanceNodes1781200000000 } from './1781200000000-AddAdHocInstanceNodes';
import { SimplifyRengles1781300000000 } from './1781300000000-SimplifyRengles';
import { EnableFuzzySearch1781400000000 } from './1781400000000-EnableFuzzySearch';
import { DropCordonsColumns1781500000000 } from './1781500000000-DropCordonsColumns';
import { AddNumberOfCordons1781600000000 } from './1781600000000-AddNumberOfCordons';
import { DropHasPinya1781700000000 } from './1781700000000-DropHasPinya';
import { AddFigureMode1781800000000 } from './1781800000000-AddFigureMode';
import { AddNetaFigureMode1781900000000 } from './1781900000000-AddNetaFigureMode';
import { TagPositionTypes1782000000000 } from './1782000000000-TagPositionTypes';
import { RemoveNoPresentat1782100000000 } from './1782100000000-RemoveNoPresentat';
import { AddSegmentDistributionFields1782200000000 } from './1782200000000-AddSegmentDistributionFields';
import { DropOldCompositionTables1782300000000 } from './1782300000000-DropOldCompositionTables';
import { CreateCompositions1782400000000 } from './1782400000000-CreateCompositions';
import { AddPersonNotesEmoji1782500000000 } from './1782500000000-AddPersonNotesEmoji';
import { AddInstanceNodeSourceUniqueIndex1782600000000 } from './1782600000000-AddInstanceNodeSourceUniqueIndex';
import { AddNodeAssignmentSegment1782700000000 } from './1782700000000-AddNodeAssignmentSegment';
import { RenameClimbPathToClimbIndicator1782800000000 } from './1782800000000-RenameClimbPathToClimbIndicator';
import { AddCordonsObertsEnabled1782900000000 } from './1782900000000-AddCordonsObertsEnabled';
import { ConvertTimestampsToTimestamptz1783000000000 } from './1783000000000-ConvertTimestampsToTimestamptz';
import { CreatePersonDelegates1783100000000 } from './1783100000000-CreatePersonDelegates';
import { CreateLegalDocuments1783200000000 } from './1783200000000-CreateLegalDocuments';
import { CreateAuditLogs1783300000000 } from './1783300000000-CreateAuditLogs';
import { AddUserPrivacyConsent1783400000000 } from './1783400000000-AddUserPrivacyConsent';
import { SeedLegalDocuments1783500000000 } from './1783500000000-SeedLegalDocuments';
import { AddLegalDocumentRequiresConsent1783600000000 } from './1783600000000-AddLegalDocumentRequiresConsent';
import { AddPersonDelegatePrimaryAndOtherType1783700000000 } from './1783700000000-AddPersonDelegatePrimaryAndOtherType';
import { DropPersonManagedBy1783800000000 } from './1783800000000-DropPersonManagedBy';
import { FixLegalDocumentsTextAndStyle1783900000000 } from './1783900000000-FixLegalDocumentsTextAndStyle';
import { MakeUsersEmailNullable1784000000000 } from './1784000000000-MakeUsersEmailNullable';
import { AddNodeAssignmentConflictIndexes1784100000000 } from './1784100000000-AddNodeAssignmentConflictIndexes';
import { DropNodeAssignmentDuplicateUniques1784200000000 } from './1784200000000-DropNodeAssignmentDuplicateUniques';
import { RenameSegmentIsVisibleToIsPublished1784300000000 } from './1784300000000-RenameSegmentIsVisibleToIsPublished';
import { CreateNews1784300000000 } from './1784300000000-CreateNews';
import { CreatePushSubscriptions1784400000000 } from './1784400000000-CreatePushSubscriptions';
import { AddPushFieldsToNews1784500000000 } from './1784500000000-AddPushFieldsToNews';
import { TagCategory1784600000000 } from './1784600000000-TagCategory';
import { TagCatalog1784700000000 } from './1784700000000-TagCatalog';
import { TagCatalogLegacyPlurals1784800000000 } from './1784800000000-TagCatalogLegacyPlurals';
import { AddTecnicaTag1784900000000 } from './1784900000000-AddTecnicaTag';
import { AddDecorationNodeShapes1785000000000 } from './1785000000000-AddDecorationNodeShapes';
import { UnifyAndRenameDirectionZones1785100000000 } from './1785100000000-UnifyAndRenameDirectionZones';
import { AddDireccioPinyaToTecnicaTag1785200000000 } from './1785200000000-AddDireccioPinyaToTecnicaTag';
import { AddHotPathIndexes1785300000000 } from './1785300000000-AddHotPathIndexes';
import { AddPersonSearchTrigramIndexes1785400000000 } from './1785400000000-AddPersonSearchTrigramIndexes';
import { CreateNotificationLogs1785500000000 } from './1785500000000-CreateNotificationLogs';
import { CreateNotificationSchedules1785600000000 } from './1785600000000-CreateNotificationSchedules';
import { AddNotificationLogScheduleIndexes1785700000000 } from './1785700000000-AddNotificationLogScheduleIndexes';
import { DeleteEmptyPendingAttendances1785800000000 } from './1785800000000-DeleteEmptyPendingAttendances';
import { RemovePartnerDelegateType1785900000000 } from './1785900000000-RemovePartnerDelegateType';
import { AddEventNotes1785800000000 } from './1785800000000-AddEventNotes';
import { UniqueFigureInstanceSortOrder1786000000000 } from './1786000000000-UniqueFigureInstanceSortOrder';
import { AddSeasonConstraints1786100000000 } from './1786100000000-AddSeasonConstraints';
import { DropEventSeasonId1786200000000 } from './1786200000000-DropEventSeasonId';
import { AddNodeStandsOn1786300000000 } from './1786300000000-AddNodeStandsOn';
import { NullPresetNodeColors1786400000000 } from './1786400000000-NullPresetNodeColors';
import { CreateCollaSettings1786500000000 } from './1786500000000-CreateCollaSettings';
import { AddRehearsalDefaults1786600000000 } from './1786600000000-AddRehearsalDefaults';
import { RenameIsXicallaToManual1786700000000 } from './1786700000000-RenameIsXicallaToManual';
import { AddRefreshTokenUserAgent1786800000000 } from './1786800000000-AddRefreshTokenUserAgent';
import { AddPushSubscriptionTestedAudit1787000000000 } from './1787000000000-AddPushSubscriptionTestedAudit';
import { AddUserPwaInstalledAt1787100000000 } from './1787100000000-AddUserPwaInstalledAt';
import { AddPersonDeletedAudit1787200000000 } from './1787200000000-AddPersonDeletedAudit';
import { AddRevisionCounters1787300000000 } from './1787300000000-AddRevisionCounters';
import { AddAbsenceStreakThresholds1787400000000 } from './1787400000000-AddAbsenceStreakThresholds';
import { ImportPersonGenders1787500000000 } from './1787500000000-ImportPersonGenders';

export const migrations: (new () => MigrationInterface)[] = [
  InitialSchema1748600000000,
  AddUpdatedAtToRengles1749106300000,
  AddUpdatedAtToMissingTables1749106400000,
  AddPersonInstanceUniqueConstraint1749106500000,
  RemoveFigureFamily1780982679300,
  RestoreProjectionColumnsAndReferenceElements1781000000000,
  DropSourceVariantOrder1781100000000,
  AddAdHocInstanceNodes1781200000000,
  SimplifyRengles1781300000000,
  EnableFuzzySearch1781400000000,
  DropCordonsColumns1781500000000,
  AddNumberOfCordons1781600000000,
  DropHasPinya1781700000000,
  AddFigureMode1781800000000,
  AddNetaFigureMode1781900000000,
  TagPositionTypes1782000000000,
  RemoveNoPresentat1782100000000,
  AddSegmentDistributionFields1782200000000,
  DropOldCompositionTables1782300000000,
  CreateCompositions1782400000000,
  AddPersonNotesEmoji1782500000000,
  AddInstanceNodeSourceUniqueIndex1782600000000,
  AddNodeAssignmentSegment1782700000000,
  RenameClimbPathToClimbIndicator1782800000000,
  AddCordonsObertsEnabled1782900000000,
  ConvertTimestampsToTimestamptz1783000000000,
  CreatePersonDelegates1783100000000,
  CreateLegalDocuments1783200000000,
  CreateAuditLogs1783300000000,
  AddUserPrivacyConsent1783400000000,
  SeedLegalDocuments1783500000000,
  AddLegalDocumentRequiresConsent1783600000000,
  AddPersonDelegatePrimaryAndOtherType1783700000000,
  DropPersonManagedBy1783800000000,
  FixLegalDocumentsTextAndStyle1783900000000,
  MakeUsersEmailNullable1784000000000,
  AddNodeAssignmentConflictIndexes1784100000000,
  DropNodeAssignmentDuplicateUniques1784200000000,
  RenameSegmentIsVisibleToIsPublished1784300000000,
  CreateNews1784300000000,
  CreatePushSubscriptions1784400000000,
  AddPushFieldsToNews1784500000000,
  TagCategory1784600000000,
  TagCatalog1784700000000,
  TagCatalogLegacyPlurals1784800000000,
  AddTecnicaTag1784900000000,
  AddDecorationNodeShapes1785000000000,
  UnifyAndRenameDirectionZones1785100000000,
  AddDireccioPinyaToTecnicaTag1785200000000,
  AddHotPathIndexes1785300000000,
  AddPersonSearchTrigramIndexes1785400000000,
  CreateNotificationLogs1785500000000,
  CreateNotificationSchedules1785600000000,
  AddNotificationLogScheduleIndexes1785700000000,
  DeleteEmptyPendingAttendances1785800000000,
  RemovePartnerDelegateType1785900000000,
  AddEventNotes1785800000000,
  UniqueFigureInstanceSortOrder1786000000000,
  AddSeasonConstraints1786100000000,
  DropEventSeasonId1786200000000,
  AddNodeStandsOn1786300000000,
  NullPresetNodeColors1786400000000,
  CreateCollaSettings1786500000000,
  AddRehearsalDefaults1786600000000,
  RenameIsXicallaToManual1786700000000,
  AddRefreshTokenUserAgent1786800000000,
  AddPushSubscriptionTestedAudit1787000000000,
  AddUserPwaInstalledAt1787100000000,
  AddPersonDeletedAudit1787200000000,
  AddRevisionCounters1787300000000,
  AddAbsenceStreakThresholds1787400000000,
  ImportPersonGenders1787500000000,
];
