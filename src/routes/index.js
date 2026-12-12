// Barrel file: imports all route arrays and combines them in correct order.
// Must be `import` (not `export ... from`) — a re-export only forwards the
// binding to modules importing FROM this file, it does not create a local
// variable usable below, which is what routes0/routes2/routes3 need.
import { healthRoutes } from "./health.js";
import { songsRoutes } from "./songs.js";
import { membersRoutes } from "./members.js";
import { teamsRoutes } from "./teams.js";
import { plansRoutes } from "./plans.js";
import { scheduledPeopleRoutes } from "./scheduledPeople.js";
import { attendanceRoutes } from "./attendances.js";
import { adminSchedulingRoutes } from "./adminScheduling.js";
import { portalRoutes } from "./portal.js";
import { planTemplatesRoutes } from "./planTemplates.js";
import { emailRoutes } from "./email.js";
import { statsRoutes } from "./stats.js";
import { fcmRoutes } from "./fcm.js";
import { mediaRoutes } from "./media.js";
import { annotationsRoutes } from "./annotations.js";
import { icalRoutes } from "./ical.js";
import { directoryRoutes } from "./directory.js";
import { checklistRoutes } from "./checklist.js";
import { audioRoutes } from "./audio.js";
import { replacementRoutes } from "./replacement.js";
import { invitationRoutes } from "./invitation.js";
import { pollsRoutes } from "./polls.js";
import { announcementsRoutes } from "./announcements.js";
import { messagesRoutes } from "./messages.js";
import { csvRoutes } from "./csv.js";
import { pcoSyncRoutes } from "./pcoSync.js";
import { eventsRoutes } from "./events.js";
import { searchRoutes } from "./search.js";
import { webhooksRoutes } from "./webhooks.js";
import { autoScheduleRoutes } from "./autoSchedule.js";
import { resourcesRoutes } from "./resources.js";
import { memberRoutes } from "./member.js";
import { coursesRoutes } from "./courses.js";
import { memberCoursesRoutes } from "./memberCourses.js";
import { participationRequestsRoutes } from "./participationRequests.js";
import { eventParticipantsRoutes } from "./eventParticipants.js";
import { pageVisibilityRoutes } from "./pageVisibility.js";
import { backupsRoutes } from "./backups.js";

// Combined arrays preserving original ordering
const routes0 = [
  ...healthRoutes,
  ...songsRoutes,
  ...membersRoutes,
  ...teamsRoutes,
  ...plansRoutes,
  ...scheduledPeopleRoutes,
  ...attendanceRoutes,
  ...adminSchedulingRoutes,
  ...portalRoutes,
  ...planTemplatesRoutes,
  ...emailRoutes,
  ...statsRoutes,
];

const routes2 = [
  ...fcmRoutes,
  ...mediaRoutes,
  ...annotationsRoutes,
];

const routes3 = [
  ...icalRoutes,
  ...directoryRoutes,
  ...checklistRoutes,
  ...audioRoutes,
  ...replacementRoutes,
  ...invitationRoutes,
  ...pollsRoutes,
  ...announcementsRoutes,
  ...messagesRoutes,
  ...csvRoutes,
  ...pcoSyncRoutes,
  ...eventsRoutes,
  ...searchRoutes,
  ...webhooksRoutes,
  ...autoScheduleRoutes,
  ...resourcesRoutes,
  ...memberRoutes,
  ...coursesRoutes,
  ...memberCoursesRoutes,
  ...participationRequestsRoutes,
  ...eventParticipantsRoutes,
  ...pageVisibilityRoutes,
  ...backupsRoutes,
];

export { routes0, routes2, routes3 };
