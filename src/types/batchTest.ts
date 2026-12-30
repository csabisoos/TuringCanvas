export interface TestCase {
  id: string;
  input: string;
  expected?: 'accept' | 'reject';
  actual?: 'accept' | 'reject' | 'limit' | 'error';
  passed?: boolean;
  errorMessage?: string;
}
