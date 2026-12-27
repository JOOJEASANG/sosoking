// The administrator's approval record of a creator, reduced to what the account window shows.
export function creatorBadge(role){
 const name=typeof role?.name==='string'?role.name.trim():'';
 return role?.enabled===true&&name?{name}:null;
}
