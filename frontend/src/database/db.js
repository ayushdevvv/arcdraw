import Dexie from "dexie";

class ArcdrawDatabase extends Dexie {
  constructor() {
    super("arcdraw-local");

    this.version(1).stores({
      boards: "id, guestId, title, createdAt, updatedAt, starred"
    });

    this.version(2).stores({
      boards: "id, guestId, cloudId, title, createdAt, updatedAt, starred"
    }).upgrade(async (transaction) => {
      await transaction.table("boards").toCollection().modify((board) => {
        board.cloudId ||= null;
        board.shareToken ||= null;
      });
    });

    this.version(3).stores({
      boards: "id, guestId, cloudId, title, createdAt, updatedAt, starred",
      notes: "id, guestId, roomId, title, createdAt, updatedAt, linkedElementId"
    });

    this.version(4).stores({
      boards: "id, guestId, cloudId, title, kind, createdAt, updatedAt, starred",
      notes: "id, guestId, roomId, title, createdAt, updatedAt, linkedElementId",
      projectItems: "id, guestId, roomId, kind, status, updatedAt, deletedAt, linkedElementId, linkedNoteId"
    }).upgrade(async (transaction) => {
      await transaction.table("boards").toCollection().modify((board) => {
        board.kind ||= "board";
      });
    });

    this.version(5).stores({
      boards: "id, guestId, cloudId, folderId, title, kind, createdAt, updatedAt, starred",
      notes: "id, guestId, roomId, title, createdAt, updatedAt, linkedElementId",
      projectItems: "id, guestId, roomId, kind, status, updatedAt, deletedAt, linkedElementId, linkedNoteId",
      folders: "id, guestId, name, createdAt, updatedAt"
    }).upgrade(async (transaction) => {
      await transaction.table("boards").toCollection().modify((board) => {
        board.folderId ||= null;
      });
    });

    // Local-first workspace ecosystem. These tables are private to this browser
    // profile and work without an ArcDraw account or network connection.
    this.version(6).stores({
      boards: "id, guestId, cloudId, folderId, title, kind, createdAt, updatedAt, starred",
      notes: "id, guestId, roomId, title, createdAt, updatedAt, linkedElementId",
      projectItems: "id, guestId, roomId, kind, status, updatedAt, deletedAt, linkedElementId, linkedNoteId",
      folders: "id, guestId, name, createdAt, updatedAt",
      localWorkspaces: "id, slug, name, updatedAt",
      localProjects: "id, workspaceId, key, status, priority, updatedAt, archivedAt",
      localTasks: "id, workspaceId, projectId, key, status, priority, assigneeId, dueDate, updatedAt, archivedAt",
      localMilestones: "id, workspaceId, projectId, sequence, dueDate, updatedAt",
      localChannels: "id, workspaceId, name, type, updatedAt",
      localMessages: "id, workspaceId, projectId, channelId, parentId, createdAt",
      localDocuments: "id, workspaceId, projectId, title, updatedAt, archivedAt",
      localTeams: "id, workspaceId, name, updatedAt, archivedAt",
      localActivities: "id, workspaceId, projectId, type, createdAt",
      localResources: "id, workspaceId, projectId, provider, updatedAt"
    });
  }
}

export const db = new ArcdrawDatabase();
