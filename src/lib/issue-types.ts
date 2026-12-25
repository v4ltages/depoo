export const ISSUE_STATUSES = [
  'open',
  'in_progress',
  'resolved',
  'dismissed',
] as const

export const ISSUE_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const

export type IssueStatus = (typeof ISSUE_STATUSES)[number]
export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number]

/** An open or in-progress issue, as shown outside the issue list. */
export interface ActiveIssue {
  id: string
  title: string
  severity: IssueSeverity
  status: IssueStatus
  reportedOn: string
}
