// Only actionable creator requests and explicit consent changes are notifications.
export const alertKinds={services:['flixStudioRequests','작품 요청·협업'],claims:['flixCreatorClaims','인증 신청'],profiles:['flixCreatorDrafts','소개 신청'],feedback:['flixCreatorFeedback','제작자 요청사항'],consent:['flixCreatorConsent','작품 소개 동의']};
export function shouldNotifyCreator(kind,row,review){if(!row)return false;switch(kind){case 'services':case 'claims':case 'feedback':return row.state==='pending';case 'profiles':return !!row.updatedAt&&(!review?.sourceUpdatedAt||!row.updatedAt.isEqual(review.sourceUpdatedAt));case 'consent':return row.state==='agreed'||row.state==='withdrawn'&&!row.processedAt;default:return false}}
export function countText(n){return n===null?'확인 불가':n>=30?'30+':String(n)}
