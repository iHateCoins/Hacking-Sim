// Public instruction catalog: serializable IDs, plain-language controls and result schema.
// This module contains no world access. The execution adapter is separate.
const spec=(label,args,description,fields)=>Object.freeze({label,args:Object.freeze(args.map(Object.freeze)),description,fields});
export const SYSTEM_INSTRUCTIONS=Object.freeze({
 identity:spec('Read execution identity',[],'Read the current virtual computer, user and access mode.','host, user, kind, folder, local'),
 cwd:spec('Get current folder',[],'Read this program’s current folder.','Text path'),
 cd:spec('Change current folder',[['Folder','~']],'Change only this program’s working folder.','Text path'),
 ls:spec('List readable folder entries',[['Folder','.'],['First item',1]],'Up to 24 readable entries per page. Positions start at 1.','items (name, path, type), total, next, path'),
 stat:spec('Read file properties',[['Path','.']],'Inspect permitted metadata, not file contents.','path, type, owner, public, size, created, modified'),
 cat:spec('Read text file',[['Path','~/README.txt'],['First character',1]],'Read up to 2048 characters from a permitted non-binary file.','text, total, next, path'),
 mkdir:spec('Create folder',[['Path','~/Reports']],'Create a new folder in a writable directory.','Text path'),
 create:spec('Create text file',[['Path','~/report.txt'],['Text','']],'Create a new file. Existing files are never overwritten by this instruction.','Text path'),
 write:spec('Replace existing text file',[['Path','~/report.txt'],['Text','']],'Replace an existing editable text file using normal permissions.','Text path'),
 exists:spec('Check whether a readable path exists',[['Path','~/report.txt']],'Returns false for missing or inaccessible paths.','True / false'),
 append:spec('Append text to file',[['Path','~/report.txt'],['Text','']],'Append to an existing editable local text file; total limit 128000 characters.','Text path'),
 copy:spec('Copy local file',[['Source','~/report.txt'],['Destination','~/report-copy.txt']],'Timed copy of a readable local file to a new path, without overwriting.','Destination path'),
 move:spec('Move local file',[['Source','~/report.txt'],['Destination','~/report-old.txt']],'Timed move of a writable local file to a new path, without overwriting.','Destination path'),
 resources:spec('Read computer resources',[],'Read the owned computer’s current hardware and allocations.','host, cpu, gpu, ramUsed, ramTotal, condition, networkUsed, networkCapacity, storage'),
 connection:spec('Read current connection',[],'Read only the player’s own attached interface.','online, name, link, publicIp, lan, gateway'),
 devices:spec('List owned devices',[],'List only computers and routers owned by the player. Does not inspect other networks.','items (address, host, type, active)'),
 deviceResources:spec('Read owned device resources',[['Owned device address','']],'Use an address from List owned devices; blank means primary computer.','host, active, cpu, gpu, ramUsed, ramTotal, condition, storage'),
 processes:spec('List owned device processes',[['Owned device address',''],['First item',1]],'Read Resource Monitor rows from an owned computer, up to 24 at a time.','items (name, ram, cpu, gpu, mbps), total, next'),
 installed:spec('List installed software',[['First item',1]],'Read installed packages and licenses on the primary computer.','items (name, kind, active), total, next'),
 computeStatus:spec('Read owned compute status',[['Owned device address','']],'Read the owned device’s workload and condition. No workload changes.','active, mode, capacity, condition, cycles, repeat'),
 securityStatus:spec('Read own protection status',[],'Read the player’s Network & Security settings and unread alert count.','firewall, monitor, autoPatch, isolated, autoContain, unread'),
 networkReports:spec('List observed network reports',[['First item',1]],'Read previously recorded manual terminal observations. Does not contact a network.','items (id, kind, subject, minute, total, captured), total, next'),
 networkReportRows:spec('Read observed report entries',[['Report ID',1],['First item',1]],'Read the saved entries of a manual inspection. Observations can be stale.','items, total, next, reportedTotal, kind, subject, minute'),
 sessionList:spec('List live terminal sessions',[['First item',1]],'Read the top remote session of each existing terminal. Handles are valid only within this run.','items (handle, host, user, kind, folder, owned), total, next'),
 sessionInfo:spec('Read live session information',[['Session handle','']],'Check an existing session without creating a connection.','handle, host, user, kind, folder, owned'),
 sessionFolder:spec('List readable session folder',[['Session handle',''],['Folder','.'],['First item',1]],'Read metadata for a folder through an existing session; no file contents or writes.','items (name, path, type), total, next, path'),
 sessionStat:spec('Read session file properties',[['Session handle',''],['Path','.']],'Read permitted metadata through an existing session, without changing its working directory.','path, type, owner, public, size, created, modified'),
 trafficSummary:spec('Read own traffic totals',[],'Requires installed NetScope. Read the same recorded totals and allocations as NetScope.','capacity, allocated, received, sent'),
 trafficEvents:spec('List own traffic events',[['First item',1]],'Requires installed NetScope. Read recorded events on owned devices.','items (minute, device, app, peer, direction, bytes, kind), total, next'),
 numericStats:spec('Analyze numeric samples',[['Number list',0]],'GPU-accounted descriptive statistics for a nonempty list of up to 128 numbers.','count, sum, mean, min, max, standardDeviation'),
 ownedServices:spec('Request owned device service status',[['Owned device address','']],'Network-accounted status request on the attached personal LAN. Only owned computers; blank selects the primary computer.','host, address, items (service, active, version)'),
 mailHeaders:spec('List operator mail headers',[['First item',1]],'Read the player’s own operator inbox headers; does not mark messages read.','items (id, from, subject, time, read), total, next'),
 securityAlerts:spec('List own security alerts',[['First item',1]],'Read recorded warnings from Network & Security; does not acknowledge alerts.','items (id, minute, level, message, read), total, next'),
 protectionAudit:spec('Read own security audit',[],'Read summary counts from the existing personal security audit. No new network inspection.','exposedCount, stale, weak, safe, monitor, backup'),
 enableProtection:spec('Enable own protection',[['Protection setting','firewall']],'Enable firewall, monitor, isolated (inbound isolation) or autoContain. Cannot disable protections.','setting, enabled'),
 patchOwned:spec('Update owned libraries',[],'Timed maintenance operation using the existing personal patch service.','updated'),
 computeQuote:spec('Estimate owned compute workload',[['Owned device address',''],['Workload mode','distributed']],'Read the existing compute estimate for mining, distributed or research. Does not start work or spend funds.','capacity, power, cost, efficiency, difficulty, nul, fiat, research'),
 computeHistory:spec('List own compute history',[['First item',1]],'Read recorded compute workload history.','items (minute, device, text, kind), total, next'),
 computeFinishCycle:spec('Stop own compute after current cycle',[['Owned device address','']],'Allow an existing paid cycle to finish, then stop repeating. Does not cancel or start paid work.','address, repeat'),
 trafficSamples:spec('List own traffic samples',[['First item',1]],'Requires NetScope. Read recorded bandwidth samples, from NetScope.','items (minute, allocated, capacity), total, next'),
 programRuns:spec('List program runs',[['First item',1]],'Read current processes and recent completed runs from Program Manager. Does not expose other programs’ variables or inputs.','items (id, name, status, steps, ram, peakRam, revision), total, next'),
 scheduleList:spec('List scheduled applications',[['First item',1]],'Read saved schedule status and launch counts. Does not expose launch inputs.','items (id, path, mode, enabled, next, interval, last, runs), total, next'),
 backupCreate:spec('Create home backup',[],'Create a versioned private home-folder backup of the active workstation; unchanged content does not consume another version.','minute, size'),
 protectionDetails:spec('List own exposed services',[['First item',1]],'Read existing personal security audit entries. No new inspection.','items (address, host, service, port, version, knownIssues, weak), total, next'),
 backupDevice:spec('Backup owned computer',[['Owned device address','']],'Create a bounded home-file snapshot on a powered owned computer. Empty address means active workstation.','id, minute, size, unchanged'),
 backupVersions:spec('List backup versions',[['First item',1]],'Read owned backup version metadata only; no file contents or automatic restore.','items (id, source, host, minute, size), total, next'),
 backupStatus:spec('Read home backup status',[],'Read the time and size of the current home folder backup.','available, minute, size'),
 financeAccounts:spec('Read own account balances',[],'Read only the player’s own simulated checking and savings balances.','items (type, balance)'),
 financeHistory:spec('Read own account history',[['Account type','checking'],['First item',1]],'Read bounded history from own simulated checking or savings account only.','items, total, next'),
 clock:spec('Read system time',[],'Read Prestige OS date and time.','minute, date, time')
});

// Presentation-only groups. Stable instruction IDs and serialized source remain unchanged.
export const SYSTEM_GROUPS=Object.freeze({
 'Files and folders':['cwd','cd','ls','stat','cat','mkdir','create','write','exists','append','copy','move'],
 'Computer and software':['identity','resources','devices','deviceResources','processes','installed','computeStatus','securityStatus','numericStats','mailHeaders','securityAlerts','protectionAudit','enableProtection','patchOwned','computeQuote','computeHistory','computeFinishCycle','programRuns','scheduleList','backupStatus','backupCreate','backupDevice','backupVersions','protectionDetails'],
 'Network observations':['connection','networkReports','networkReportRows','trafficSummary','trafficEvents','ownedServices','trafficSamples'],
 'Existing sessions':['sessionList','sessionInfo','sessionFolder','sessionStat'],
 'Finance':['financeAccounts','financeHistory'],
 'Time':['clock']
});

// Stable textual aliases for the future GLS compiler; serialized M18 IDs remain unchanged.
const namespaces={"fs":"cwd cd ls stat cat mkdir create write exists append copy move","system":"identity resources devices deviceResources computeStatus securityStatus numericStats mailHeaders securityAlerts protectionAudit enableProtection patchOwned computeQuote computeHistory computeFinishCycle backupStatus backupCreate backupDevice backupVersions protectionDetails","net":"connection networkReports networkReportRows trafficSummary trafficEvents ownedServices trafficSamples","session":"sessionList sessionInfo sessionFolder sessionStat","process":"processes programRuns scheduleList","software":"installed","time":"clock","finance":"financeAccounts financeHistory"};
export const SYSTEM_NAMESPACES=Object.freeze(Object.fromEntries(Object.entries(namespaces).map(([ns,ids])=>[ns,Object.freeze(Object.fromEntries(ids.split(' ').map(id=>[id,id])))])));
export function resolveSystemInstruction(name){
 if(typeof name!=='string')return null;
 const parts=name.split('.');if(parts.length!==2)return null;
 const [ns,member]=parts;
 if(!Object.hasOwn(SYSTEM_NAMESPACES,ns)||!Object.hasOwn(SYSTEM_NAMESPACES[ns],member))return null;
 return SYSTEM_NAMESPACES[ns][member];
}
