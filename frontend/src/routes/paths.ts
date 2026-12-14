import type { UserRole } from '../context/AuthContext';

export const ROUTES = {
  HOME: '/',
  TUTORS: '/tutors',
  RESOURCES: '/resources',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  VERIFY_EMAIL: '/verify-email',
  APPROVE_LEARNER: '/approve-learner',
  ACCEPT_MODERATOR: '/accept-moderator',
  SETTINGS: '/settings',
  BOOKINGS: '/bookings',
  LIBRARY: '/library',
  MESSAGES: '/messages',
  PARENT_DASHBOARD: '/parent/dashboard',
  TUTOR_DASHBOARD: '/tutor/dashboard',
  TUTOR_PROFILE: '/tutor/profile',
  TUTOR_VERIFICATION: '/tutor/verification',
  TUTOR_EARNINGS: '/tutor/earnings',
  TUTOR_OFFERS: '/tutor/offers',
  TUTOR_OFFER_NEW: '/tutor/offers/new',
  TUTOR_SCHEDULE: '/tutor/schedule',
  TUTOR_RESOURCES: '/tutor/resources',
  TUTOR_RESOURCE_NEW: '/tutor/resources/new',
  MODERATION_QUEUE: '/moderation',
  MODERATION_RESOLVED: '/moderation/resolved',
  DEV_HEALTH: '/dev/health',
  DEV_FORM_DEMO: '/dev/form-validation',
} as const;

export const DASHBOARDS: Record<UserRole, string> = {
  learner: ROUTES.BOOKINGS,
  parent: ROUTES.PARENT_DASHBOARD,
  tutor: ROUTES.TUTOR_DASHBOARD,
  moderator: ROUTES.MODERATION_QUEUE,
};
