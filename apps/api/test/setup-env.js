process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  'postgresql://test:test@localhost:5432/test?schema=public';
process.env.DIRECT_URL = process.env.DATABASE_URL;
process.env.JWT_ACCESS_SECRET =
  'test-only-secret-with-more-than-thirty-two-characters';
process.env.JWT_ISSUER = 'pocketwise-api';
process.env.JWT_AUDIENCE = 'pocketwise-mobile';
