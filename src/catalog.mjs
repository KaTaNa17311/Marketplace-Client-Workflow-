export const categories = ["Space", "Robotics", "IP", "Defence", "AI", "Media", "Telecom", "Cybersecurity", "Data Privacy", "Fintech"];
const sampleFirms = [
  { id: "orbit", name: "Orbit Legal", monogram: "OL", color: "blue", fields: ["Space", "Defence", "Telecom"], brief: "Commercial agreements, licensing and regulatory work for aerospace and satellite companies.", review: [2499, "2 days"], draft: [5499, "4 days"] },
  { id: "meridian", name: "Meridian Counsel", monogram: "MC", color: "green", fields: ["AI", "Data Privacy", "Cybersecurity"], brief: "Counsel for AI products, data protection and technology transactions.", review: [1999, "2 days"], draft: [4499, "4 days"] },
  { id: "kavya", name: "Kavya Rao", monogram: "KR", color: "clay", fields: ["IP", "Media", "AI"], brief: "Independent lawyer focused on IP licensing, media contracts and technology partnerships.", review: [1499, "2 days"], draft: [3499, "3 days"] },
  { id: "vector", name: "Vector & Co.", monogram: "V", color: "violet", fields: ["Robotics", "Defence", "IP"], brief: "Contracts for hardware development, robotics procurement and IP ownership.", review: [2799, "3 days"], draft: [5999, "5 days"] },
  { id: "signal", name: "Signal Law", monogram: "SL", color: "slate", fields: ["Telecom", "Media", "Data Privacy"], brief: "Regulatory and commercial counsel for telecom operators, publishers and digital platforms.", review: [2299, "2 days"], draft: [4799, "4 days"] },
  { id: "anirudh", name: "Anirudh Menon", monogram: "AM", color: "rose", fields: ["Fintech", "Cybersecurity", "Data Privacy"], brief: "Independent lawyer working on digital payments, software agreements and data governance.", review: [1799, "2 days"], draft: [3999, "3 days"] }
];


export const services = [
  {id:'review', name:'Review', title:'Document Review'},
  {id:'draft', name:'Draft', title:'Complete Draft'},
  {id:'consult', name:'Consult', title:'Private Consultation'}
];

export function createCatalog(custom) {
  const firms = custom ? JSON.parse(custom) : sampleFirms.map(firm => ({...firm, consult:[50, 'Reply in 1–2 days']}));
  if (!Array.isArray(firms) || !firms.length) throw new Error('PORTAL_FIRMS_JSON must contain one or more firms.');
  const byId = new Map();
  for (const firm of firms) {
    if (!firm || typeof firm.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(firm.id) || byId.has(firm.id)
      || !['name','monogram','brief'].every(key => typeof firm[key] === 'string' && firm[key].trim() && firm[key].length <= (key === 'brief' ? 500 : key === 'monogram' ? 4 : 100))
      || !Array.isArray(firm.fields) || !firm.fields.length || !firm.fields.every(field => categories.includes(field))
      || !services.every(({id}) => Array.isArray(firm[id]) && firm[id].length === 2 && Number.isSafeInteger(firm[id][0]) && firm[id][0] >= 0
        && typeof firm[id][1] === 'string' && firm[id][1].trim() && firm[id][1].length <= 80)) {
      throw new Error('Every firm needs a unique ID, name, monogram, brief, practice areas, and valid Review, Draft and Consult rates and turnaround.');
    }
    const colors = ['blue','green','clay','violet','slate','rose'];
    const {id,name,monogram,brief,fields,review,draft,consult} = firm;
    byId.set(id,{id,name,monogram,brief,fields,review,draft,consult,color:colors.includes(firm.color) ? firm.color : 'blue'});
  }
  return {categories,services,firms:[...byId.values()],byId,sample:!custom};
}
