// Public instruction catalog: serializable IDs, plain-language controls and result schema.
// This module contains no world access. The execution adapter is separate.
const spec=(label,args,description,fields)=>Object.freeze({label,args:Object.freeze(args.map(Object.freeze)),description,fields});
export const SYSTEM_INSTRUCTIONS=Object.freeze({
 cwd:spec('Get current folder',[],'Read this program’s current virtual folder.','Text path'),
 cd:spec('Change current folder',[['Folder','~']],'Change only this program’s working folder.','Text path'),
 ls:spec('List readable folder entries',[['Folder','.'],['First item',1]],'Up to 24 readable entries per page. Positions start at 1.','items (name, path, type), total, next, path'),
 stat:spec('Read file properties',[['Path','.']],'Inspect permitted metadata, not file contents.','path, type, owner, public, size, created, modified'),
 cat:spec('Read text file',[['Path','~/README.txt'],['First character',1]],'Read up to 2048 characters from a permitted non-binary file.','text, total, next, path'),
 mkdir:spec('Create folder',[['Path','~/Reports']],'Create a new folder in a writable virtual directory.','Text path'),
 create:spec('Create text file',[['Path','~/report.txt'],['Text','']],'Create a new file. Existing files are never overwritten by this instruction.','Text path'),
 write:spec('Replace existing text file',[['Path','~/report.txt'],['Text','']],'Replace an existing editable virtual text file using normal permissions.','Text path'),
 exists:spec('Check whether a readable path exists',[['Path','~/report.txt']],'Returns false for missing or inaccessible paths.','True / false'),
 append:spec('Append text to file',[['Path','~/report.txt'],['Text','']],'Append to an existing editable local text file; total limit 128000 characters.','Text path'),
 copy:spec('Copy local file',[['Source','~/report.txt'],['Destination','~/report-copy.txt']],'Timed copy of a readable local file to a new path, without overwriting.','Destination path'),
 move:spec('Move local file',[['Source','~/report.txt'],['Destination','~/report-old.txt']],'Timed move of a writable local file to a new path, without overwriting.','Destination path'),
 resources:spec('Read computer resources',[],'Read the owned computer’s current simulated hardware and allocations.','host, cpu, gpu, ramUsed, ramTotal, condition, networkUsed, networkCapacity, storage'),
 connection:spec('Read current connection',[],'Read only the player’s own attached interface.','online, name, link, publicIp, lan, gateway'),
 devices:spec('List owned devices',[],'List only computers and routers owned by the player. Does not inspect other networks.','items (address, host, type, active)'),
 deviceResources:spec('Read owned device resources',[['Owned device address','']],'Use an address from List owned devices; blank means primary computer.','host, active, cpu, gpu, ramUsed, ramTotal, condition, storage'),
 processes:spec('List owned device processes',[['Owned device address',''],['First item',1]],'Read Resource Monitor rows from an owned computer, up to 24 at a time.','items (name, ram, cpu, gpu, mbps), total, next'),
 installed:spec('List installed software',[['First item',1]],'Read installed packages and licenses on the primary computer.','items (name, kind, active), total, next'),
 computeStatus:spec('Read owned compute status',[['Owned device address','']],'Read the owned device’s workload and condition. No workload changes.','active, mode, capacity, condition, cycles, repeat'),
 securityStatus:spec('Read own protection status',[],'Read the player’s Network & Security settings and unread alert count.','firewall, monitor, autoPatch, isolated, autoContain, unread'),
 clock:spec('Read game time',[],'Read current simulated time, not the device clock.','minute, date, time')
});
