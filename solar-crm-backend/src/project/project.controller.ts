import {
  Controller,
  Get,
  Req,
  Post,
  Patch,
  Body,
  Res,
  Param,
  UploadedFiles,
  UploadedFile,
UseGuards,
UseInterceptors,
Query,
ParseIntPipe,
} from '@nestjs/common';

import { ProjectService } from './project.service';
import {
  FilesInterceptor, FileInterceptor,
} from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import type { Response } from 'express';
import { ProjectStaffNotificationService } from './project-staff-notification.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('project')
export class ProjectController {
  constructor(
    private readonly projectService: ProjectService,

    private readonly projectStaffNotificationService: ProjectStaffNotificationService,
  ) {}

  @Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
)
@Post(':id/reworks')
createProjectRework(
  @Param('id', ParseIntPipe) projectId: number,
  @Body() body: any,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.createProjectRework(
    projectId,
    body,
    currentUser,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
)
@Get(':id/reworks')
getProjectReworks(
  @Param('id', ParseIntPipe) projectId: number,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.getProjectReworks(
    projectId,
    currentUser,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
)
@Post(':id/reworks/:reworkId/materials')
addProjectReworkMaterial(
  @Param('id', ParseIntPipe) projectId: number,
  @Param('reworkId', ParseIntPipe) reworkId: number,
  @Body() body: any,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.addProjectReworkMaterial(
    projectId,
    reworkId,
    body,
    currentUser,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
)
@Patch(':id/reworks/:reworkId/materials/:materialId')
updateProjectReworkMaterial(
  @Param('id', ParseIntPipe) projectId: number,
  @Param('reworkId', ParseIntPipe) reworkId: number,
  @Param('materialId', ParseIntPipe) reworkMaterialId: number,
  @Body() body: any,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.updateProjectReworkMaterial(
    projectId,
    reworkId,
    reworkMaterialId,
    body,
    currentUser,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER')
@Post(':id/reworks/:reworkId/materials/:materialId/issue')
issueProjectReworkMaterial(
  @Param('id', ParseIntPipe) projectId: number,
  @Param('reworkId', ParseIntPipe) reworkId: number,
  @Param('materialId', ParseIntPipe) materialId: number,
  @Body() body: any,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.issueProjectReworkMaterial(
    projectId,
    reworkId,
    materialId,
    body,
    currentUser,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER')
@Post(':id/reworks/:reworkId/expenses')
addProjectReworkExpense(
  @Param('id', ParseIntPipe) projectId: number,
  @Param('reworkId', ParseIntPipe) reworkId: number,
  @Body() body: any,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.addProjectReworkExpense(
    projectId,
    reworkId,
    body,
    currentUser,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER')
@Post(':id/reworks/:reworkId/payments')
addProjectReworkPayment(
  @Param('id', ParseIntPipe) projectId: number,
  @Param('reworkId', ParseIntPipe) reworkId: number,
  @Body() body: any,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.addProjectReworkPayment(
    projectId,
    reworkId,
    body,
    currentUser,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER')
@Patch(':id/reworks/:reworkId/status')
updateProjectReworkStatus(
  @Param('id', ParseIntPipe) projectId: number,
  @Param('reworkId', ParseIntPipe) reworkId: number,
  @Body() body: any,
  @CurrentUser() currentUser: any,
) {
  return this.projectService.updateProjectReworkStatus(
    projectId,
    reworkId,
    body,
    currentUser,
  );
}

  @Post('create')
create(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.create(
    body,
    user,
  );
}

  @Post('create-with-calculation')
createWithCalculation(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createWithCalculation(body, user);
}

  @Get()
findAll(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
    @Query('search') search?: string,
  @Query('status') status?: string,
  @Query('completedOnly') completedOnly?: string,
  @Query('projectType') projectType?: string,
  @Query('projectWorkState') projectWorkState?: string,
  @Query('loanStatus') loanStatus?: string,
  @Query('loanActivity')
loanActivity?: string,

@Query('subsidyActivity')
subsidyActivity?: string,

@Query('electricityActivity')
electricityActivity?: string,

@Query('executionActivity')
executionActivity?: string,

@Query('executionStatus')
executionStatus?: string,

@Query('executionScheduledFrom')
executionScheduledFrom?: string,

@Query('executionScheduledTo')
executionScheduledTo?: string,

@Query('activityMatchMode')
activityMatchMode?: string,
  @Query('subsidyCategory')
subsidyCategory?: string,
  @Query('branch') branch?: string,
  @Query('owner') owner: string = '',
    @Query('fromDate') fromDate?: string,
  @Query('toDate') toDate?: string,

  @Query('minPaymentPercentage')
  minPaymentPercentage?: string,

  @Query('maxPaymentPercentage')
  maxPaymentPercentage?: string,

  @Query('legacyFilter') legacyFilter?: string,
@Query('legacyYear') legacyYear?: string,
@CurrentUser() user?: any,
) {
  return this.projectService.findAll(
  {
    page: Number(page || 1),
    limit: Number(limit || 20),
        search: search || '',
    status: status || '',
    completedOnly:
      completedOnly === 'true'
        ? 'true'
        : '',
    projectType: projectType || '',
    projectWorkState: projectWorkState || '',
    loanStatus: loanStatus || '',
    loanActivity:
  loanActivity || '',

subsidyActivity:
  subsidyActivity || '',

electricityActivity:
  electricityActivity || '',

executionActivity:
  executionActivity || '',

executionStatus:
  executionStatus || '',

executionScheduledFrom:
  executionScheduledFrom || '',

executionScheduledTo:
  executionScheduledTo || '',

activityMatchMode:
  activityMatchMode === 'ANY'
    ? 'ANY'
    : 'ALL',
    subsidyCategory:
  subsidyCategory || '',
    branch: branch || '',
    owner: owner || '',
        fromDate: fromDate || '',
    toDate: toDate || '',

    minPaymentPercentage:
      minPaymentPercentage || '',

    maxPaymentPercentage:
      maxPaymentPercentage || '',

    legacyFilter: legacyFilter || '',
legacyYear: legacyYear || '',
  },
  user,
);
}

@Get('export/list')
getProjectExportData(
    @Query('search') search?: string,
  @Query('status') status?: string,
  @Query('completedOnly')
  completedOnly?: string,
  @Query('projectType')
  projectType?: string,
  @Query('projectWorkState')
  projectWorkState?: string,
  @Query('loanStatus')
  loanStatus?: string,
  @Query('loanActivity')
loanActivity?: string,

@Query('subsidyActivity')
subsidyActivity?: string,

@Query('electricityActivity')
electricityActivity?: string,

@Query('executionActivity')
executionActivity?: string,

@Query('executionStatus')
executionStatus?: string,

@Query('executionScheduledFrom')
executionScheduledFrom?: string,

@Query('executionScheduledTo')
executionScheduledTo?: string,

@Query('activityMatchMode')
activityMatchMode?: string,
  @Query('subsidyCategory')
subsidyCategory?: string,
  @Query('branch') branch?: string,
  @Query('owner') owner: string = '',
    @Query('fromDate')
  fromDate?: string,

  @Query('toDate')
  toDate?: string,

  @Query('minPaymentPercentage')
  minPaymentPercentage?: string,

  @Query('maxPaymentPercentage')
  maxPaymentPercentage?: string,

  @Query('legacyFilter')
  legacyFilter?: string,
  @Query('legacyYear')
  legacyYear?: string,
  @CurrentUser() user?: any,
) {
  return this.projectService.getProjectExportData(
    {
            search: search || '',
      status: status || '',

      completedOnly:
        completedOnly === 'true'
          ? 'true'
          : '',

      projectType:
        projectType || '',

      projectWorkState:
        projectWorkState || '',
      loanStatus: loanStatus || '',
      loanActivity:
  loanActivity || '',

subsidyActivity:
  subsidyActivity || '',

electricityActivity:
  electricityActivity || '',

executionActivity:
  executionActivity || '',

executionStatus:
  executionStatus || '',

executionScheduledFrom:
  executionScheduledFrom || '',

executionScheduledTo:
  executionScheduledTo || '',

activityMatchMode:
  activityMatchMode === 'ANY'
    ? 'ANY'
    : 'ALL',
      subsidyCategory:
  subsidyCategory || '',
      branch: branch || '',
      owner: owner || '',
            fromDate: fromDate || '',
      toDate: toDate || '',

      minPaymentPercentage:
        minPaymentPercentage || '',

      maxPaymentPercentage:
        maxPaymentPercentage || '',

      legacyFilter:
        legacyFilter || '',
      legacyYear: legacyYear || '',
    },
    user,
  );
}

  @Get(':id/documents')
getProjectDocuments(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getProjectDocuments(
    Number(id),
    user,
  );
}

@Patch('documents/:id/delete')
deleteProjectDocument(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.deleteProjectDocument(
    Number(id),
    user,
  );
}

@Patch('documents/:id/customer-visibility')
updateDocumentCustomerVisibility(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateDocumentCustomerVisibility(
    id,
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
)
@Post('material-master')
createMaterialMaster(
  @Body() body: any,
) {
  return this.projectService
    .createMaterialMaster(
      body,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
)
@Post('material-master/image/upload')
@UseInterceptors(
  FilesInterceptor(
    'files',
    1,
  ),
)
uploadMaterialMasterImage(
  @UploadedFiles()
  files: any[],
) {
  const file =
    files?.[0];

  return this.projectService
    .uploadMaterialMasterImage(
      file,
    );
}

@Get('material-master')
getMaterialMasters(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('search') search?: string,
  @Query('category') category?: string,
  @Query('showHidden') showHidden?: string,
  @Query('activeOnly') activeOnly?: string,
) {
  return this.projectService.getMaterialMasters({
    page: Number(page || 1),
    limit: Number(limit || 20),
    search: search || '',
    category: category || '',
    showHidden:
      showHidden === 'true'
        ? 'true'
        : 'false',
    activeOnly:
      activeOnly === 'true'
        ? 'true'
        : 'false',
  });
}

@Roles('OWNER', 'PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'STOCK_MANAGER')

@Patch('material-master/:id')
updateMaterialMaster(
  @Param('id') id: string,
  @Body() body: any,
) {
  return this.projectService.updateMaterialMaster(
    Number(id),
    body,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'STOCK_MANAGER')

@Patch('material-master/:id/delete')
deleteMaterialMaster(@Param('id') id: string) {
  return this.projectService.deleteMaterialMaster(Number(id));
}

@Roles('OWNER', 'PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'STOCK_MANAGER')

@Patch('material-master/:id/enable')
enableMaterialMaster(@Param('id') id: string) {
  return this.projectService.enableMaterialMaster(
    Number(id),
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Post('vendor')
createVendor(@Body() body: any) {
  return this.projectService.createVendor(body);
}

@Get('vendor')
getVendors(
  @Query('activeOnly') activeOnly?: string,
) {
  return this.projectService.getVendors(
    activeOnly === 'true',
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('trading/dealer-search')
searchTradingDealers(
  @Query('search') search?: string,
) {
  return this.projectService.searchTradingDealers(
    search || '',
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('trading/referral-staff')
searchReferralStaff(
  @Query('search') search?: string,
) {
  return this.projectService.searchReferralStaff(
    search || '',
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('vendor/:id')
updateVendor(
  @Param('id') id: string,
  @Body() body: any,
) {
  return this.projectService.updateVendor(
    Number(id),
    body,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('vendor/:id/delete')
disableVendor(@Param('id') id: string) {
  return this.projectService.disableVendor(Number(id));
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('vendor/:id/enable')
enableVendor(@Param('id') id: string) {
  return this.projectService.enableVendor(Number(id));
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Post('contractor-master')
createProjectContractor(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createProjectContractor(body, user);
}

@Get('contractor-master')
getProjectContractors(
  @Query('activeOnly') activeOnly?: string,
) {
  return this.projectService.getProjectContractors(
    activeOnly === 'true',
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('contractor-master/:id')
updateProjectContractor(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateProjectContractor(
    Number(id),
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('contractor-master/:id/delete')
disableProjectContractor(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.disableProjectContractor(
    Number(id),
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('contractor-master/:id/enable')
enableProjectContractor(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.enableProjectContractor(
    Number(id),
    user,
  );
}

@Patch('contractor-assignment/:id')
updateContractorAssignment(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateContractorAssignment(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
)
@Post(
  'contractor-assignment/:id/reassign',
)
reassignContractorAssignment(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.reassignContractorAssignment(
    Number(id),
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Post('cleaning/assign')
assignProjectCleaning(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.assignProjectCleaning(
    body,
    user,
  );
}

@Get(':id/cleaning-assignments')
getProjectCleaningAssignments(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getProjectCleaningAssignments(
    Number(id),
    user,
  );
}

@Get('cleaning/my')
getMyCleaningAssignments(
  @CurrentUser() user: any,
) {
  return this.projectService.getMyCleaningAssignments(user);
}

@Patch('cleaning/:id')
updateCleaningAssignment(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateCleaningAssignment(
    Number(id),
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Patch('cleaning/:id/hide')
hideCleaningAssignment(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.hideCleaningAssignment(
    Number(id),
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Get('cleaning/reminders')
getCleaningReminders(
  @Query('type') type: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getCleaningReminders(
    type,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Get('cleaning/by-date')
getCleaningByDate(
  @Query('date') date: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getCleaningByDate(
    date,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Get('contractor-reschedule')
listContractorRescheduleRequests(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService.listContractorRescheduleRequests(
    query,
    user,
  );
}

@Post('contractor-reschedule/request')
requestContractorReschedule(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.requestContractorReschedule(
    body,
    user,
  );
}

@Get('contractor-reschedule/my')
getMyContractorRescheduleRequests(
  @CurrentUser() user: any,
) {
  return this.projectService.getMyContractorRescheduleRequests(user);
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Get('contractor-reschedule/pending')
getPendingContractorRescheduleRequests(
  @CurrentUser() user: any,
) {
  return this.projectService.getPendingContractorRescheduleRequests(user);
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('contractor-reschedule/:id/approve')
approveContractorRescheduleRequest(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.approveContractorRescheduleRequest(
    Number(id),
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('contractor-reschedule/:id/reject')
rejectContractorRescheduleRequest(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.rejectContractorRescheduleRequest(
    Number(id),
    body,
    user,
  );
}

@Post('contractor-proof/upload')
@UseInterceptors(FilesInterceptor('files', 10))
uploadContractorProofs(
  @UploadedFiles() files: any[],
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.uploadContractorProofs(
    files,
    body,
    user,
  );
}

@Patch('contractor-proof/:id/hide')
hideContractorProof(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.hideContractorProof(
    Number(id),
    body,
    user,
  );
}

@Post('contractor-proof/:id/replace')
@UseInterceptors(
  FileInterceptor('file'),
)
replaceContractorProof(
  @Param('id') id: string,
  @UploadedFile() file: any,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.replaceContractorProof(
    Number(id),
    file,
    body,
    user,
  );
}

@Post('contractor-assignment/:id/remaining-material')
@UseInterceptors(
  FilesInterceptor('files', 10),
)
saveContractorRemainingMaterial(
  @Param('id') id: string,
  @UploadedFiles() files: any[],
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.saveContractorRemainingMaterial(
    Number(id),
    body,
    files,
    user,
  );
}

@Get('contractor-assignment/:id/remaining-material')
getContractorRemainingMaterials(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getContractorRemainingMaterials(
    Number(id),
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'INSPECTION_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
)
@Get('contractor-assignments/register')
getContractorAssignmentRegister(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('search') search?: string,
  @Query('status') status?: string,
  @Query('workScope') workScope?: string,
  @Query('contractorId') contractorId?: string,
  @Query('projectId') projectId?: string,
@Query('projectName') projectName?: string,

@Query('branch')
branch?: string,

@Query('projectOwnerId')
projectOwnerId?: string,

@Query('scheduledFrom')
scheduledFrom?: string,

@Query('scheduledTo')
scheduledTo?: string,

@CurrentUser() user?: any,
) {
  return this.projectService.getContractorAssignmentRegister(
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
      search: search || '',
      status: status || '',
      workScope: workScope || '',
      contractorId: contractorId || '',
      projectId: projectId || '',
projectName: projectName || '',

branch: branch || '',

projectOwnerId:
  projectOwnerId || '',

scheduledFrom:
  scheduledFrom || '',

scheduledTo:
  scheduledTo || '',
    },
    user,
  );
}

@Get('contractor-assignment/:id/proofs')
getContractorProofs(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getContractorProofs(
    Number(id),
    user,
  );
}

@Post('contractor-comment')
addContractorComment(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.addContractorComment(
    body,
    user,
  );
}

@Get('contractor-assignment/:id/comments')
getContractorComments(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getContractorComments(
    Number(id),
    user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
  'SOLAR_FRANCHISE'
)

@Post('material-request')
createMaterialRequest(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createMaterialRequest(
    body,
    user,
  );
}

@Get(':id/material-requests')
getProjectMaterialRequests(
  @Param('id') id: string,
) {
  return this.projectService.getProjectMaterialRequests(
    Number(id),
  );
}


@Get('location-master/states')
getCrmLocationStates() {
  return this.projectService.getCrmLocationStates();
}

@Get('location-master/districts')
getCrmLocationDistricts(
  @Query('stateCode', ParseIntPipe)
  stateCode: number,
) {
  return this.projectService.getCrmLocationDistricts(
    stateCode,
  );
}

@Get('location-master/tehsils')
getCrmLocationTehsils(
  @Query('districtCode', ParseIntPipe)
  districtCode: number,
) {
  return this.projectService.getCrmLocationTehsils(
    districtCode,
  );
}

@Roles('OWNER')
@Get('branch-settings')
getBranchSettings() {
  return this.projectService.getBranchSettings();
}

@Roles('OWNER')
@Patch('branch-settings/:id')
updateBranchSettings(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
) {
  return this.projectService.updateBranchSettings(
    id,
    body,
  );
}

@Roles('OWNER')
@Get('service-locations')
getCrmServiceLocations() {
  return this.projectService.getCrmServiceLocations();
}

@Roles('OWNER')
@Post('service-locations')
createCrmServiceLocation(
  @Body() body: any,
) {
  return this.projectService.createCrmServiceLocation(
    body,
  );
}

@Roles('OWNER')
@Patch('service-locations/:id')
updateCrmServiceLocation(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
) {
  return this.projectService.updateCrmServiceLocation(
    id,
    body,
  );
}

@Roles('OWNER')
@Post('branch')
createBranch(@Body() body: any) {
  return this.projectService.createBranch(
    body,
  );
}

@Get('branch')
getBranches() {
  return this.projectService.getBranches();
}

@Roles('OWNER')
@Patch('branch/:id/delete')
deleteBranch(
  @Param('id') id: string,
) {
  return this.projectService.deleteBranch(
    Number(id),
  );
}

@Get('purchase-orders')
getPurchaseOrders(
  @Query('page')
  page?: string,

  @Query('limit')
  limit?: string,

  @Query('search')
  search?: string,

  @Query('projectSearch')
projectSearch?: string,

@Query('materialSearch')
materialSearch?: string,

@Query('materialType')
materialType?: string,

@Query('materialSpec')
materialSpec?: string,

  @Query('status')
  status?: string,

  @Query('branch')
  branch?: string,

  @Query('owner')
  owner?: string,

  @Query('projectWorkState')
  projectWorkState?: string,
) {
  return this.projectService.getPurchaseOrders({
    page:
      Number(page || 1),

    limit:
      Number(limit || 20),

    search:
      search || '',

      projectSearch:
  projectSearch || '',

materialSearch:
  materialSearch || '',

  materialType:
  materialType || '',

materialSpec:
  materialSpec || '',

    status:
      status || '',

    branch:
      branch || '',

    owner:
      owner || '',

    projectWorkState:
      projectWorkState || '',
  });
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
  'MEETING_MANAGER',
)
@Post('purchase-order')
createPurchaseOrder(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createPurchaseOrder(
    body,
    user,
  );
}

@Get('purchase-order/:id')
getPurchaseOrderById(
  @Param('id') id: string,
) {
  return this.projectService.getPurchaseOrderById(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Post('proforma-invoice')
createProformaInvoice(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createProformaInvoice(
    body,
    user,
  );
}

@Get('proforma-invoices')
getProformaInvoices(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('search') search?: string,
  @Query('status') status?: string,
  @Query('vendorId') vendorId?: string,
  @Query('vendorName') vendorName?: string,
  @Query('material') material?: string,
  @Query('fromDate') fromDate?: string,
  @Query('toDate') toDate?: string,
) {
  return this.projectService.getProformaInvoices({
    page: Number(page || 1),
    limit: Number(limit || 20),
    search: search || '',
    status: status || '',
    vendorId: vendorId || '',
    vendorName: vendorName || '',
    material: material || '',
    fromDate: fromDate || '',
    toDate: toDate || '',
  });
}

@Get('proforma-invoice/:id')
getProformaInvoiceById(
  @Param('id') id: string,
) {
  return this.projectService.getProformaInvoiceById(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Post('proforma-invoice/manual')
createManualProformaInvoice(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createManualProformaInvoice(
    body,
    user,
  );
}

@Get('proforma-invoice/:id/pdf')
generateProformaInvoicePdf(
  @Param('id') id: string,
  @Res() res: Response,
) {
  return this.projectService.generateProformaInvoicePdf(
    Number(id),
    res,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Patch('proforma-invoice/:id/hide')
hideProformaInvoice(
  @Param('id') id: string,
  @Body('reason') reason: string,
  @CurrentUser() user: any,
) {
  return this.projectService.hideProformaInvoice(
    Number(id),
    reason || '',
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Post('final-invoice')
createFinalInvoice(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createFinalInvoice(
    body,
    user,
  );
}

@Get('final-invoices')
getFinalInvoices(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('search') search?: string,
  @Query('status') status?: string,
  @Query('vendorId') vendorId?: string,
  @Query('vendorName') vendorName?: string,
  @Query('material') material?: string,
  @Query('fromDate') fromDate?: string,
  @Query('toDate') toDate?: string,
) {
  return this.projectService.getFinalInvoices({
    page: Number(page || 1),
    limit: Number(limit || 20),
    search: search || '',
    status: status || '',
    vendorId: vendorId || '',
    vendorName: vendorName || '',
    material: material || '',
    fromDate: fromDate || '',
    toDate: toDate || '',
  });
}

@Get('final-invoice/:id')
getFinalInvoiceById(
  @Param('id') id: string,
) {
  return this.projectService.getFinalInvoiceById(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD'
)
@Post('proforma-invoice/:id/final-invoice')
createFinalInvoiceFromProforma(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createFinalInvoiceFromProforma(
    Number(id),
    user,
    body,
  );
}

@Get('final-invoice/:id/pdf')
generateFinalInvoicePdf(
  @Param('id') id: string,
  @Res() res: Response,
) {
  return this.projectService.generateFinalInvoicePdf(
    Number(id),
    res,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD'
)
@Patch('final-invoice/:id/hide')
hideFinalInvoice(
  @Param('id') id: string,
  @Body('reason') reason: string,
  @CurrentUser() user: any,
) {
  return this.projectService.hideFinalInvoice(
    Number(id),
    reason || '',
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD'
)
@Post('final-invoice/manual')
createManualFinalInvoice(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createFinalInvoice(
    body,
    user,
  );
}

@Roles('PROJECT_CONTRACTOR')
@Post('contractor-sla/delay/request')
requestContractorSlaDelay(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.requestContractorSlaDelay(
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Get('contractor-sla/delay/pending')
getPendingContractorSlaDelays(
  @CurrentUser() user: any,
) {
  return this.projectService.getPendingContractorSlaDelays(
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Patch('contractor-sla/delay/:id/review')
reviewContractorSlaDelay(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.reviewContractorSlaDelay(
    id,
    body,
    user,
  );
}

@Roles('PROJECT_CONTRACTOR', 'OWNER', 'PROJECT_MANAGER')
@Patch('contractor-sla/work/:id/resume')
resumeContractorSlaWork(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.resumeContractorSlaWork(
    id,
    user,
  );
}

@Roles('OWNER')
@Get('contractor-sla/settings')
getContractorSlaSettings(
  @CurrentUser() user: any,
) {
  return this.projectService.getContractorSlaSettings(user);
}

@Roles('OWNER')
@Patch('contractor-sla/settings')
updateContractorSlaSettings(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateContractorSlaSettings(
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'PROJECT_CONTRACTOR')
@Get('contractor-sla/assignment/:id/penalties')
getContractorSlaPenalties(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.getContractorSlaPenalties(
    id,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')
@Post('contractor-sla/assignment/:id/accrue')
accrueContractorSlaPenalties(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.accrueContractorSlaPenalties(
    id,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'PROJECT_CONTRACTOR')
@Get('contractor-sla/assignment/:id/summary')
getContractorSlaSummary(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.getContractorSlaSummary(id, user);
}

@Roles('OWNER')
@Patch('contractor-sla/penalty/:id/waive')
waiveContractorSlaPenalty(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.waiveContractorSlaPenalty(
    id,
    body,
    user,
  );
}

@Roles('OWNER')
@Patch('contractor-sla/penalty/:id/adjust')
adjustContractorSlaPenalty(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.adjustContractorSlaPenalty(
    id,
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'SOLAR_FRANCHISE')
@Post('contractor/assign')
assignContractorToProject(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.assignContractorToProject(
    body,
    user,
  );
}


@Roles('OWNER', 'PROJECT_MANAGER')
@Get(':id/contractor-whatsapp-confirmations')
getProjectContractorWhatsappConfirmations(
  @Param('id', ParseIntPipe) id: number,
) {
  return this.projectService
    .getProjectContractorWhatsappConfirmations(id);
}

@Get(':id/contractor-assignments')
getProjectContractorAssignments(
  @Param('id') id: string,
) {
  return this.projectService.getProjectContractorAssignments(
    Number(id),
  );
}

@Roles('PROJECT_CONTRACTOR')
@Get('contractor/my-projects')
getMyContractorProjects(
  @CurrentUser() user: any,
) {
  return this.projectService.getMyContractorProjects(user);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD'
)
@Get('accounts/finance-hub')
getFinanceHubSummary() {
  return this.projectService.getFinanceHubSummary();
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('accounts/project-profit')
getProjectProfitSummary(@Query() query: any) {
  return this.projectService.getProjectProfitSummary(query);
}

@Roles('OWNER', 'ACCOUNT_MANAGER')
@Post('ledger-entry')
createLedgerEntry(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createLedgerEntry(
    body,
    user,
  );
}

@Get('ledger')
getLedgerEntries(
  @Query('partyName') partyName?: string,
  @Query('partyType') partyType?: string,
  @Query('projectId') projectId?: string,
  @Query('sourceType') sourceType?: string,
  @Query('entryType') entryType?: string,
  @Query('fromDate') fromDate?: string,
  @Query('toDate') toDate?: string,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
) {
  return this.projectService.getLedgerEntries({
    partyName,
    partyType,
    projectId: projectId ? Number(projectId) : undefined,
    sourceType,
    entryType,
    fromDate,
    toDate,
    page: Number(page || 1),
    limit: Number(limit || 20),
  });
}

@Get('ledger/summary')
getLedgerOutstandingSummary() {
  return this.projectService.getLedgerOutstandingSummary();
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD'
)
@Get('accounts/outstanding-summary')
getFinanceOutstandingSummary() {
  return this.projectService.getFinanceOutstandingSummary();
}

@Get(':id/accounts-summary')
getProjectAccountsSummary(
  @Param('id') id: string,
) {
  return this.projectService.getProjectAccountsSummary(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('finance-summary')
getFinanceSummary(
  @Query() query: any,
  @Req() req: any,
) {
  return this.projectService.getFinanceSummary(
    query,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('account-expenses/summary')
getAccountExpenseSummary() {
  return this.projectService.getAccountExpenseSummary();
}

@Roles('OWNER', 'ACCOUNT_MANAGER', 'PAYMENT_MANAGER')
@Get('cash-management/transactions')
getCashManagementTransactions() {
  return this.projectService.getCashManagementTransactions();
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
)
@Get('cash-management/companies')
getCashManagementCompanies() {
  return this.projectService.getCashManagementCompanies();
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
)
@Get('cash-management/bank-accounts')
getCashManagementBankAccounts() {
  return this.projectService.getCashManagementBankAccounts();
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Post('cash-management/map-transaction')
mapCashManagementTransaction(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.mapCashManagementTransaction(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Post('cash-management/bulk-map-transactions')
bulkMapCashManagementTransactions(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.bulkMapCashManagementTransactions(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
)
@Get('cash-management/mapping-history')
getCashManagementMappingHistory(
  @Query('sourceType') sourceType: string,
  @Query('sourceId', ParseIntPipe) sourceId: number,
) {
  return this.projectService.getCashManagementMappingHistory(
    sourceType,
    sourceId,
  );
}

@Roles(
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Post('account-expenses/:expenseId/confirm-contractor-payment')
confirmContractorPaymentSettlement(
  @Param('expenseId', ParseIntPipe) expenseId: number,
  @Body() body: {
    paymentMode?: string;
    paymentReference?: string;
    proofUrl?: string;
    netPaidAmount?: number;
  },
  @Req() req: any,
) {
  return this.projectService.confirmContractorPaymentSettlement(
    expenseId,
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('account-expenses/:expenseId/contractor-settlement-preview')
previewContractorPaymentSettlement(
  @Param('expenseId', ParseIntPipe) expenseId: number,
  @Req() req: any,
) {
  return this.projectService.previewContractorPaymentSettlement(
    expenseId,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Post('account-expenses')
createAccountExpense(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.createAccountExpense(
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Patch('account-expenses/:expenseId')
updateAccountExpense(
  @Param('expenseId', ParseIntPipe)
  expenseId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.updateAccountExpense(
    expenseId,
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Patch('account-expenses/:expenseId/hide')
hideAccountExpense(
  @Param('expenseId', ParseIntPipe)
  expenseId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.hideAccountExpense(
    expenseId,
    body,
    req.user,
  );
}

@Get('account-expenses/project-search')
searchProjectsForAccountExpense(
  @Query('search') search?: string,
) {
  return this.projectService.searchProjectsForAccountExpense(
    search || '',
  );
}

@Post('account-expenses/request')
createMyAccountExpenseRequest(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.createAccountExpense(
    body,
    req.user,
  );
}

@Get('account-expenses/my')
getMyAccountExpenses(
  @Query() query: any,
  @Req() req: any,
) {
  return this.projectService.getMyAccountExpenses(
    query,
    req.user,
  );
}

@Post('account-expenses/proof/upload')
@UseInterceptors(FilesInterceptor('files', 1))
async uploadAccountExpenseProof(
  @UploadedFiles() files: any[],
) {
  const file = files?.[0];

  return this.projectService.uploadAccountExpenseProof(file);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('accounts/reports/salary')
getSalaryReport(@Query() query: any) {
  return this.projectService.getSalaryReport(query);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('accounts/reports/incentive')
getIncentiveReport(@Query() query: any) {
  return this.projectService.getIncentiveReport(query);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('account-expenses/report')
getAccountExpenseReport(@Query() query: any) {
  return this.projectService.getAccountExpenseReport(
    query,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('accounts/reports/monthly-profit')
getMonthlyProfitReport(@Query() query: any) {
  return this.projectService.getMonthlyProfitReport(
    query,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('accounts/reports/branch-profit')
getBranchWiseProfitReport(@Query() query: any) {
  return this.projectService.getBranchWiseProfitReport(
    query,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('accounts/reports/project-owner-profit')
getProjectOwnerWiseProfitReport(@Query() query: any) {
  return this.projectService.getProjectOwnerWiseProfitReport(
    query,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('account-expenses')
listAccountExpenses(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('staffName') staffName?: string,
  @Query('expenseType') expenseType?: string,
) {
  return this.projectService.listAccountExpenses({
    page: Number(page || 1),
    limit: Number(limit || 20),
    staffName: staffName || '',
    expenseType: expenseType || '',
  });
}

@Roles(
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Post('account-expenses/:expenseId/approve')
approveAccountExpense(
  @Param('expenseId', ParseIntPipe)
  expenseId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.approveAccountExpense(
    expenseId,
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Post('account-expenses/:expenseId/reject')
rejectAccountExpense(
  @Param('expenseId', ParseIntPipe)
  expenseId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.rejectAccountExpense(
    expenseId,
    body,
    req.user,
  );
}

@Roles('OWNER', 'ACCOUNT_MANAGER')
@Post('ledger/customer-payment')
recordCustomerPayment(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.recordCustomerPayment(
    body,
    user,
  );
}

@Roles('OWNER', 'ACCOUNT_MANAGER')
@Post('ledger/vendor-payment')
recordVendorPayment(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.recordVendorPayment(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Post('vendor-management/companies')
createVendorManagementCompany(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .createVendorManagementCompany(
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Get('vendor-management/companies')
listVendorManagementCompanies(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .listVendorManagementCompanies(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch('vendor-management/companies/:id')
updateVendorManagementCompany(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .updateVendorManagementCompany(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch(
  'vendor-management/companies/:id/hide',
)
hideVendorManagementCompany(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .hideVendorManagementCompany(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch(
  'vendor-management/companies/:id/restore',
)
restoreVendorManagementCompany(
  @Param('id', ParseIntPipe)
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .restoreVendorManagementCompany(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Get('vendor-management/vendors')
listVendorManagementVendors(
  @Query()
  query: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .listVendorManagementVendors(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Get('vendor-management/purchase-orders')
listVendorManagementPurchaseOrders(
  @Query()
  query: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .listVendorManagementPurchaseOrders(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Post('vendor-management/bills')
createVendorManagementBill(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .createVendorManagementBill(
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Get('vendor-management/bills')
listVendorManagementBills(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .listVendorManagementBills(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Get('vendor-management/bills/:id')
getVendorManagementBill(
  @Param('id', ParseIntPipe)
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getVendorManagementBill(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch('vendor-management/bills/:id')
updateVendorManagementBill(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .updateVendorManagementBill(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch(
  'vendor-management/bills/:id/hide',
)
hideVendorManagementBill(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .hideVendorManagementBill(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch(
  'vendor-management/bills/:id/restore',
)
restoreVendorManagementBill(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .restoreVendorManagementBill(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Post('vendor-management/payments')
createVendorManagementPayment(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .createVendorManagementPayment(
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Get('vendor-management/payments')
listVendorManagementPayments(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .listVendorManagementPayments(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Get('vendor-management/payments/:id')
getVendorManagementPayment(
  @Param('id', ParseIntPipe)
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getVendorManagementPayment(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch(
  'vendor-management/payments/:id/hide',
)
hideVendorManagementPayment(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .hideVendorManagementPayment(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Patch(
  'vendor-management/payments/:id/restore',
)
restoreVendorManagementPayment(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .restoreVendorManagementPayment(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Post(
  'vendor-management/bills/documents/upload',
)
@UseInterceptors(
  FilesInterceptor(
    'files',
    10,
    {
      limits: {
        fileSize:
          12 * 1024 * 1024,
      },
    },
  ),
)
uploadVendorManagementBillDocuments(
  @UploadedFiles()
  files: any[],

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .uploadVendorManagementBillDocuments(
      files,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
)
@Post(
  'vendor-management/payments/receipts/upload',
)
@UseInterceptors(
  FilesInterceptor(
    'files',
    10,
    {
      limits: {
        fileSize:
          12 * 1024 * 1024,
      },
    },
  ),
)
uploadVendorManagementPaymentReceipts(
  @UploadedFiles()
  files: any[],

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .uploadVendorManagementPaymentReceipts(
      files,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
)
@Get('billing-entities')
listBillingEntities() {
  return this.projectService
    .listBillingEntities();
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
)
@Get(
  'billing-entities/:id/invoice-number-preview',
)
getBillingInvoiceNumberPreview(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,
) {
  return this.projectService
    .getBillingInvoiceNumberPreview(
      id,
    );
}

@Get('inspections/access')
getInspectionAccess(
  @CurrentUser() user: any,
) {
  return this.projectService.getInspectionAccess(
    user,
  );
}

@Get('inspections/projects')
listInspectionProjects(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('search') search?: string,
  @Query('city') city?: string,
  @Query('zone') zone?: string,
  @Query('branchName') branchName?: string,
  @Query('projectStatus') projectStatus?: string,
  @Query('projectWorkState') projectWorkState?: string,
  @Query('projectType') projectType?: string,
  @Query('legacyYear') legacyYear?: string,
  @Query('inspectionState')
inspectionState?: string,
  @CurrentUser() user?: any,
) {
  return this.projectService.listInspectionProjects(
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
      search: search || '',
      city: city || '',
      zone: zone || '',
      branchName: branchName || '',
      projectStatus:
        projectStatus || '',
      projectWorkState:
        projectWorkState || '',
      projectType:
        projectType || '',
      legacyYear:
        legacyYear || '',
        inspectionState:
  inspectionState || '',
    },
    user,
  );
}

@Post('inspections')
createProjectInspection(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createProjectInspection(
    body,
    user,
  );
}

@Post('inspections/:inspectionId/findings')
saveProjectInspectionFindings(
  @Param('inspectionId')
  inspectionId: string,

  @Body() body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService.saveProjectInspectionDefects(
    Number(inspectionId),
    body,
    user,
  );
}

@Get(':projectId/inspections')
getProjectInspectionHistory(
  @Param('projectId')
  projectId: string,

  @CurrentUser()
  user: any,
) {
  return this.projectService.getProjectInspectionHistory(
    Number(projectId),
    user,
  );
}

@Post(
  'inspections/:inspectionId/photos/upload',
)
@UseInterceptors(
  FilesInterceptor(
    'files',
    30,
  ),
)
uploadProjectInspectionPhotos(
  @Param('inspectionId')
  inspectionId: string,

  @Body()
  body: any,

  @UploadedFiles()
  files: any[],

  @CurrentUser()
  user: any,
) {
  return this.projectService.uploadProjectInspectionPhotos(
    Number(inspectionId),
    body,
    files,
    user,
  );
}

@Post(
  'inspections/:inspectionId/remaining-material',
)
@UseInterceptors(
  FilesInterceptor(
    'files',
    30,
  ),
)
saveProjectInspectionRemainingMaterial(
  @Param('inspectionId')
  inspectionId: string,

  @Body()
  body: any,

  @UploadedFiles()
  files: any[],

  @CurrentUser()
  user: any,
) {
  return this.projectService.saveProjectInspectionRemainingMaterial(
    Number(inspectionId),
    body,
    files,
    user,
  );
}

@Get(
  'inspections/remaining-material',
)
listProjectInspectionRemainingMaterials(
  @Query('page')
  page?: string,

  @Query('limit')
  limit?: string,

  @Query('search')
  search?: string,

  @Query('city')
  city?: string,

  @CurrentUser()
  user?: any,
) {
  return this.projectService
    .listProjectInspectionRemainingMaterials(
      {
        page:
          Number(
            page || 1,
          ),

        limit:
          Number(
            limit || 10,
          ),

        search:
          search || '',

        city:
          city || '',
      },
      user,
    );
}

@Get('inspections/analytics')
getInspectionAnalytics(
  @Query('fromDate')
  fromDate?: string,

  @Query('toDate')
  toDate?: string,

  @Query('inspectionManagerId')
  inspectionManagerId?: string,

  @Query('city')
  city?: string,

  @Query('zone')
  zone?: string,

  @Query('branchName')
  branchName?: string,

  @Query('projectStatus')
  projectStatus?: string,

  @Query('overallCondition')
  overallCondition?: string,

  @Query('inspectionStatus')
  inspectionStatus?: string,

  @Query('componentType')
  componentType?: string,

  @Query('qualityStatus')
  qualityStatus?: string,

  @Query('severity')
  severity?: string,

  @Query('resolutionStatus')
  resolutionStatus?: string,

  @Query('visitPage')
visitPage?: string,

@Query('visitLimit')
visitLimit?: string,

  @CurrentUser()
  user?: any,
) {
  return this.projectService.getInspectionAnalytics(
    {
      fromDate:
        fromDate || '',

      toDate:
        toDate || '',

      inspectionManagerId:
        inspectionManagerId ||
        '',

      city:
        city || '',

      zone:
        zone || '',

      branchName:
        branchName || '',

      projectStatus:
        projectStatus || '',

      overallCondition:
        overallCondition || '',

      inspectionStatus:
        inspectionStatus || '',

      componentType:
        componentType || '',

      qualityStatus:
        qualityStatus || '',

      severity:
        severity || '',

      resolutionStatus:
        resolutionStatus || '',

        visitPage:
  Number(
    visitPage || 1,
  ),

visitLimit:
  Number(
    visitLimit || 20,
  ),
    },
    user,
  );
}

@Patch(
  'inspection-defects/:defectId',
)
updateInspectionDefect(
  @Param('defectId')
  defectId: string,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService.updateInspectionDefect(
    Number(defectId),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Post('insurance/plans')
createInsurancePlan(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .createInsurancePlan(
      body,
      user,
    );
}

@Get('insurance/plans')
listInsurancePlans(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .listInsurancePlans(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch('insurance/plans/:id')
updateInsurancePlan(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .updateInsurancePlan(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/plans/:id/hide',
)
hideInsurancePlan(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .hideInsurancePlan(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/plans/:id/restore',
)
restoreInsurancePlan(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .restoreInsurancePlan(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Post('insurance/customer-policy')
createProjectInsurance(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .createProjectInsurance(
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get('insurance/register')
listProjectInsurance(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .listProjectInsurance(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get('insurance/dashboard')
getInsuranceDashboard(
  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getInsuranceDashboard(
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get(
  ':projectId/insurance/history',
)
getProjectInsuranceHistory(
  @Param(
    'projectId',
    ParseIntPipe,
  )
  projectId: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getProjectInsuranceHistory(
      projectId,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get('insurance/requests')
listInsuranceRequests(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .listInsuranceRequests(
      query,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get(
  'insurance/requests/:id/detail',
)
getInsuranceRequestDetail(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getInsuranceRequestDetail(
      id,
      user,
    );
}

@Post('insurance/requests')
createInsuranceRequest(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .createInsuranceRequest(
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/requests/:id/approve',
)
approveInsuranceRequest(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .approveInsuranceRequest(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/requests/:id/reject',
)
rejectInsuranceRequest(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .rejectInsuranceRequest(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Post(
  'insurance/requests/:id/complete',
)
completeNewInsuranceRequest(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .completeNewInsuranceRequest(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Post(
  'insurance/requests/:id/complete-renewal',
)
completeInsuranceRenewal(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .completeInsuranceRenewal(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Post(
  'insurance/:insuranceId/documents/upload',
)
@UseInterceptors(
  FileInterceptor(
    'file',
    {
      limits: {
        fileSize:
          12 * 1024 * 1024,
      },
    },
  ),
)
uploadInsuranceDocument(
  @Param(
    'insuranceId',
    ParseIntPipe,
  )
  insuranceId: number,

  @UploadedFile()
  file: any,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .uploadInsuranceDocument(
      insuranceId,
      file,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get(
  'insurance/:insuranceId/documents',
)
getInsuranceDocuments(
  @Param(
    'insuranceId',
    ParseIntPipe,
  )
  insuranceId: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getInsuranceDocuments(
      insuranceId,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/documents/:id/customer-visibility',
)
updateInsuranceDocumentCustomerVisibility(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .updateInsuranceDocumentCustomerVisibility(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/documents/:id/hide',
)
hideInsuranceDocument(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .hideInsuranceDocument(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/documents/:id/restore',
)
restoreInsuranceDocument(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .restoreInsuranceDocument(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Post(
  'insurance/process-expiry-reminders',
)
processInsuranceExpiryReminders(
  @CurrentUser()
  user: any,
) {
  return this.projectService
    .processInsuranceExpiryReminders();
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get(
  'insurance/reminders',
)
getInsuranceReminderList(
  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getInsuranceReminderList(
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get(
  'insurance/reminders/unread-count',
)
getUnreadInsuranceReminderCount(
  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getUnreadInsuranceReminderCount(
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Get(
  'insurance/:insuranceId',
)
getProjectInsuranceById(
  @Param(
    'insuranceId',
    ParseIntPipe,
  )
  insuranceId: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getProjectInsuranceById(
      insuranceId,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'CUSTOMER_MANAGER',
)
@Patch(
  'insurance/:insuranceId',
)
updateProjectInsurance(
  @Param(
    'insuranceId',
    ParseIntPipe,
  )
  insuranceId: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .updateProjectInsurance(
      insuranceId,
      body,
      user,
    );
}

@Get('ledger/party-outstanding')
getPartyOutstanding(@Query() query: any) {
  return this.projectService.getPartyOutstandingPaginated(query);
}

@Post('ledger/:id/hide')
hideLedgerEntry(
  @Param('id') id: string,
  @Req() req: any,
) {
  return this.projectService.hideLedgerEntry(
    Number(id),
    req.user,
  );
}

@Get('purchase-order/purchasable-items')
getPurchasableMaterialRequestItems(
  @Query('projectId')
  projectId?: string,
) {
  return this.projectService.getPurchasableMaterialRequestItems(
    projectId
      ? Number(projectId)
      : undefined,
  );
}

@Get('stock/material-summary')
getMaterialWiseStockSummary(
  @Query('material') material?: string,
) {
  return this.projectService.getMaterialWiseStockSummary({
    material: material || '',
  });
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Get('stock/items')
listProjectStockItems(@Query() query: any) {
  return this.projectService.listProjectStockItems(query);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Post('stock/receive')
receiveProjectStock(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.receiveProjectStock(
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Post('stock/issue')
issueProjectStock(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.issueProjectStock(
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
'TRADING_HEAD', 'MARKETING_HEAD',
'SUBSIDY_MANAGER',
)
@Get('stock/movements')
listProjectStockMovements(
  @Query() query: any,
) {
  return this.projectService.listProjectStockMovements(
    query,
  );
}

@Get(':id/stock-movements')
getProjectStockMovements(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService.getProjectStockMovements(
    id,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get(':id/lagat-summary')
getProjectLagatSummary(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getProjectLagatSummary(
      id,
      user,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Post(':id/other-expenditure')
createProjectOtherExpenditure(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .createProjectOtherExpenditure(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Get('stock/files')

listProjectStockFiles(

  @CurrentUser() user: any,

  @Query('search')
  search?: string,

  @Query('showHidden')
  showHidden?: string,

) {

  return this.projectService.getStockFiles(

    user,

    search || '',

    showHidden === 'true',

  );

}


@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Post('stock/files/upload')
@UseInterceptors(
  FileInterceptor('file', {
    limits: {
      fileSize: 20 * 1024 * 1024,
    },
  }),
)
uploadProjectStockFile(
  @UploadedFile() file: any,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.uploadStockFile(
  file,
  body,
  user,
);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Patch('stock/files/:id/hide')
hideProjectStockFile(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.hideStockFile(
    id,
    user,
  );
}


@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Patch('stock/files/:id/restore')
restoreProjectStockFile(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.restoreStockFile(
    id,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Get('stock/file-options/dealers')
searchProjectStockFileDealers(
  @Query('search')
  search: string,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .searchStockFileDealers(
      search || '',
      user,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Get('stock/file-options/self-projects')
searchProjectStockFileSelfProjects(
  @Query('search')
  search: string,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .searchStockFileSelfProjects(
      search || '',
      user,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Get('stock/files/:id/access')
getProjectStockFileAccess(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.getStockFileAccess(
    id,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Get('stock/files/:id/download')
downloadProjectStockFile(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.getStockFileDownload(
    id,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Patch('stock/items/:id/dealer-visibility')
updateStockItemDealerVisibility(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateStockItemDealerVisibility(
    id,
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Patch('stock/movements/:movementId/hide')
hideProjectStockMovement(
  @Param('movementId', ParseIntPipe)
  movementId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.hideProjectStockMovement(
    movementId,
    body,
    req.user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Patch('stock/movements/:movementId/restore')
restoreProjectStockMovement(
  @Param('movementId', ParseIntPipe)
  movementId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.restoreProjectStockMovement(
    movementId,
    body,
    req.user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Patch('stock/items/:stockItemId/hide')
hideProjectStockItem(
  @Param('stockItemId', ParseIntPipe)
  stockItemId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.hideProjectStockItem(
    stockItemId,
    body,
    req.user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Patch('stock/items/:stockItemId/restore')
restoreProjectStockItem(
  @Param('stockItemId', ParseIntPipe)
  stockItemId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.restoreProjectStockItem(
    stockItemId,
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Get('stock/branch-wise')
getBranchWiseStockReport(@Query() query: any) {
  return this.projectService.getBranchWiseStockReport(
    query,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Post('stock/issue-to-project')
issueStockToProject(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.issueStockToProject(
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
'TRADING_HEAD', 'MARKETING_HEAD',
)
@Get('consumptions')
listProjectConsumptions(@Query() query: any) {
  return this.projectService.listProjectConsumptions(
    query,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER')
@Patch('consumptions/:consumptionId/hide')
hideProjectConsumption(
  @Param('consumptionId', ParseIntPipe)
  consumptionId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.hideProjectConsumption(
    consumptionId,
    body,
    req.user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER')
@Patch('consumptions/:consumptionId/restore')
restoreProjectConsumption(
  @Param('consumptionId', ParseIntPipe)
  consumptionId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.restoreProjectConsumption(
    consumptionId,
    body,
    req.user,
  );
}

@Get('generated-purchase-orders')
getGeneratedPurchaseOrders(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('search') search?: string,
  @Query('status') status?: string,
  @Query('vendorId') vendorId?: string,
  @Query('vendorName') vendorName?: string,
  @Query('material') material?: string,
  @Query('fromDate') fromDate?: string,
  @Query('toDate') toDate?: string,
) {
  return this.projectService.getGeneratedPurchaseOrders({
    page: Number(page || 1),
    limit: Number(limit || 20),
    search: search || '',
    status: status || '',
    vendorId: vendorId || '',
    vendorName: vendorName || '',
    material: material || '',
    fromDate: fromDate || '',
    toDate: toDate || '',
  });
}

@Get('purchase-order/:id/pdf')
generatePurchaseOrderPdf(
  @Param('id') id: string,
  @Res() res: Response,
) {
  return this.projectService.generatePurchaseOrderPdf(
    Number(id),
    res,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Patch('purchase-order/:id/hide')
hidePurchaseOrder(
  @Param('id') id: string,
  @Body('reason') reason: string,
  @CurrentUser() user: any,
) {
  return this.projectService.hidePurchaseOrder(
    Number(id),
    reason || '',
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'SUBSIDY_MANAGER',
)
@Post('purchase-order/manual')
createManualPurchaseOrder(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createManualPurchaseOrder(
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER')

@Patch('material-request-item/:id/buy')
buyMaterialRequestItem(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.buyMaterialRequestItem(
    Number(id),
    body,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'PROJECT_EXECUTIVE', 'STOCK_MANAGER', 'TRADING_MANAGER', 'TRADING_HEAD', 'MARKETING_HEAD',)
@Get('material-requests/approved-for-issue')
listApprovedMaterialRequestsForIssue(
  @Query() query: any,
) {
  return this.projectService.listApprovedMaterialRequestsForIssue(
    query,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Post('material-requests/items/:itemId/issue-stock')
issueMaterialRequestItemStock(
  @Param('itemId', ParseIntPipe)
  itemId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.issueMaterialRequestItemStock(
    itemId,
    body,
    req.user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'PROJECT_EXECUTIVE' , 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Post('stock/transfer')
transferProjectStock(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.transferProjectStock(
    body,
    req.user,
  );
}

@Get(':id/loan-detail')
getProjectLoanDetail(@Param('id') id: string) {
  return this.projectService.getProjectLoanDetail(Number(id));
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
  'SOLAR_FRANCHISE',
)

@Post(':id/loan-detail')
saveProjectLoanDetail(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.saveProjectLoanDetail(
    Number(id),
    body,
    user,
  );
}

@Get(':id/subsidy-detail')
getProjectSubsidyDetail(@Param('id') id: string) {
  return this.projectService.getProjectSubsidyDetail(Number(id));
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
  'SOLAR_FRANCHISE',
)

@Post(':id/subsidy-detail')
saveProjectSubsidyDetail(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.saveProjectSubsidyDetail(
    Number(id),
    body,
    user,
  );
}

@Get(':id/electricity-detail')
getProjectElectricityDetail(
  @Param('id') id: string,
) {
  return this.projectService.getProjectElectricityDetail(
    Number(id),
  );
}

@Roles('OWNER', 'MARKETING_HEAD', 'PROJECT_MANAGER', 'ELECTRICITY_MANAGER', 'SOLAR_FRANCHISE')

@Post(':id/electricity-detail')
saveProjectElectricityDetail(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.saveProjectElectricityDetail(
    Number(id),
    body,
    user,
  );
}

@Get(':id/electricity-works')
getProjectElectricityWorks(
  @Param('id') id: string,
) {
  return this.projectService.getProjectElectricityWorks(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'ELECTRICITY_MANAGER',
  'SOLAR_FRANCHISE',
)
@Post(':id/electricity-work')
saveProjectElectricityWork(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.saveProjectElectricityWork(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'ELECTRICITY_MANAGER',
  'SOLAR_FRANCHISE',
)
@Get(':id/solar-extensions')
getProjectSolarExtensions(
  @Param('id', ParseIntPipe) projectId: number,
  @CurrentUser() user: any,
) {
  return this.projectService.getProjectSolarExtensions(
    projectId,
    user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'ELECTRICITY_MANAGER',
  'SOLAR_FRANCHISE',
)
@Post(':id/solar-extensions')
createProjectSolarExtension(
  @Param('id', ParseIntPipe) projectId: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createProjectSolarExtension(
    projectId,
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'ELECTRICITY_MANAGER',
  'SOLAR_FRANCHISE',
)
@Patch(':id/solar-extensions/:extensionId')
updateProjectSolarExtension(
  @Param('id', ParseIntPipe) projectId: number,
  @Param('extensionId', ParseIntPipe) extensionId: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateProjectSolarExtension(
    projectId,
    extensionId,
    body,
    user,
  );
}

@Get('owners/monthly-summary')
getProjectOwnerMonthlySummary(
  @Query('fromDate') fromDate: string,
  @Query('toDate') toDate: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getProjectOwnerMonthlySummary(
    fromDate,
    toDate,
    user,
  );
}

@Get('owners/list')
getProjectOwners() {
  return this.projectService.getProjectOwners();
}

@Post('execution-activity')
createExecutionActivity(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createExecutionActivity(
    body,
    user,
  );
}

@Get(':id/execution-activities')
getProjectExecutionActivities(
  @Param('id') id: string,
) {
  return this.projectService.getProjectExecutionActivities(
    Number(id),
  );
}

@Patch('execution-activity/:id')
updateExecutionActivity(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateExecutionActivity(
    Number(id),
    body,
    user,
  );
}

@Post('execution-proof')
uploadExecutionProof(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.uploadExecutionProof(
    body,
    user,
  );
}

@Get('execution-activity/:id/proofs')
getExecutionActivityProofs(
  @Param('id') id: string,
) {
  return this.projectService.getExecutionActivityProofs(
    Number(id),
  );
}

@Post('execution-proof/upload')
@UseInterceptors(FilesInterceptor('files', 10))
uploadExecutionProofFiles(
  @UploadedFiles() files: any[],
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.uploadExecutionProofFiles(
    files,
    body,
    user,
  );
}

@Get('execution-calendar')
getExecutionCalendarActivities(
  @CurrentUser() user: any,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('date') date?: string,
  @Query('status') status?: string,
  @Query('branch') branch?: string,
  @Query('customer') customer?: string,
  @Query('owner') owner?: string,
  @Query('overdueOnly') overdueOnly?: string,
  @Query('teamSearch') teamSearch?: string,
) {
  return this.projectService.getExecutionCalendarActivities(
    user,
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
      date: date || '',
      status: status || '',
      branch: branch || '',
      customer: customer || '',
      owner: owner || '',
      overdueOnly: overdueOnly || '',
      teamSearch: teamSearch || '',
    },
  );
}

@Get('execution-reminders/summary')
async getExecutionReminderSummary(@Req() req: any) {
  return this.projectService.getExecutionReminderSummary(req.user);
}

@Get('execution-reminders')
async getExecutionReminderList(@Req() req: any) {
  return this.projectService.getExecutionReminderList(req.user);
}

@Post('execution-reminders/:activityId/dismiss')
async dismissExecutionReminder(
  @Param('activityId', ParseIntPipe) activityId: number,
  @Req() req: any,
) {
  return this.projectService.dismissExecutionReminder(activityId, req.user);
}

@Get('execution-reminders/unread-count')
async getUnreadReminderCount(@Req() req: any) {
  return this.projectService.getUnreadReminderCount(req.user);
}

@Post('execution-reminders/:activityId/read')
async markReminderAsRead(
  @Param('activityId', ParseIntPipe) activityId: number,
  @Req() req: any,
) {
  return this.projectService.markReminderAsRead(
    activityId,
    req.user,
  );
}

@Post('execution-reminders/:activityId/dismiss-user')
async dismissReminderForUser(
  @Param('activityId', ParseIntPipe) activityId: number,
  @Req() req: any,
) {
  return this.projectService.dismissReminderForUser(
    activityId,
    req.user,
  );
}

@Get('payment-collection')
async getPaymentCollectionList(
  @Query() query: any,
  @Req() req: any,
) {
  return this.projectService.getPaymentCollectionList(query, req.user);
}

@Get('payment-collection/export-csv')
async exportPaymentCollectionCsv(
  @Query() query: any,
  @Req() req: any,
  @Res() res: Response,
) {
  const result =
    await this.projectService.exportPaymentCollectionCsv(
      query,
      req.user,
    );

  const indiaDate = new Intl.DateTimeFormat(
    'en-CA',
    {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    },
  ).format(new Date());

  const fileName =
    `payment-collection-report-${indiaDate}.csv`;

  res.setHeader(
    'Content-Type',
    'text/csv; charset=utf-8',
  );

  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${fileName}"`,
  );

  res.setHeader(
    'X-Total-Projects',
    String(result.totalProjects),
  );

  return res.send(result.csvContent);
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)

@Post(':projectId/payment-installment')
async createPaymentInstallment(
  @Param('projectId', ParseIntPipe)
  projectId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.createPaymentInstallment(
    projectId,
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)

@Post('payment-collection/installments/:installmentId/receive')
async receivePaymentInstallment(
  @Param('installmentId', ParseIntPipe)
  installmentId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.receivePaymentInstallment(
    installmentId,
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)

@Post('payment-collection/installments/:installmentId/approve')
approvePaymentInstallment(
  @Param('installmentId', ParseIntPipe)
  installmentId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.approvePaymentInstallment(
    installmentId,
    body,
    req.user,
  );
}

@Roles(
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)

@Post('payment-collection/installments/:installmentId/reject')
rejectPaymentInstallment(
  @Param('installmentId', ParseIntPipe)
  installmentId: number,

  @Body() body: any,

  @Req() req: any,
) {
  return this.projectService.rejectPaymentInstallment(
    installmentId,
    body,
    req.user,
  );
}

@Roles('OWNER')
@Patch('payment-collection/installments/:id/edit-installment')
updatePaymentInstallment(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updatePaymentInstallment(
    Number(id),
    body,
    user,
  );
}

@Roles('OWNER')
@Patch('payment-collection/installments/:id/edit-payment')
updatePaymentEntry(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updatePaymentEntry(
    Number(id),
    body,
    user,
  );
}

@Get('approval-reminders')
async getApprovalReminderList(
  @Req() req: any,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
) {
  return this.projectService.getApprovalReminderList(
    req.user,
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
    },
  );
}

@Get('approval-reminders/unread-count')
async getUnreadApprovalReminderCount(@Req() req: any) {
  return this.projectService.getUnreadApprovalReminderCount(req.user);
}

@Get('purchase-reminders')
async getPurchaseReminderList(
  @Req() req: any,

  @Query('page')
  page?: string,

  @Query('limit')
  limit?: string,
) {
  return this.projectService
    .getPurchaseReminderList(
      req.user,
      {
        page:
          Number(page || 1),

        limit:
          Number(limit || 20),
      },
    );
}

@Get('purchase-reminders/unread-count')
async getUnreadPurchaseReminderCount(
  @Req() req: any,
) {
  return this.projectService.getUnreadPurchaseReminderCount(
    req.user,
  );
}

@Get('document-reminders')
async getDocumentReminderList(
  @Req() req: any,

  @Query('page')
  page?: string,

  @Query('limit')
  limit?: string,
) {
  return this.projectService.getDocumentReminderList(
    req.user,
    {
      page:
        Number(page || 1),

      limit:
        Number(limit || 20),
    },
  );
}

@Get('document-reminders/unread-count')
async getUnreadDocumentReminderCount(
  @Req() req: any,
) {
  return this.projectService.getUnreadDocumentReminderCount(
    req.user,
  );
}

@Get('loan-reminders')
async getLoanReminderList(
  @Req() req: any,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
) {
  return this.projectService.getLoanReminderList(
    req.user,
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
    },
  );
}

@Get('loan-reminders/unread-count')
async getUnreadLoanReminderCount(
  @Req() req: any,
) {
  return this.projectService.getUnreadLoanReminderCount(
    req.user,
  );
}

/*
 * Timeline configuration options.
 *
 * Returns the real CRM modules and their
 * available activities/statuses for the
 * OWNER timeline-rule searchable dropdown.
 */

@Get(
  'timeline/project-search',
)
searchProjectTimelinePerformanceProjects(
  @Query()
  query: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .searchProjectTimelinePerformanceProjects(
      query,
      user,
    );
}

@Get('timeline/options')
getProjectTimelineOptions() {
  return this.projectService
    .getProjectTimelineOptions();
}

@Get('timeline/rules')
getProjectTimelineRules(
  @Query() query: any,
) {
  return this.projectService
    .listProjectTimelineRules(
      query,
    );
}

@Get('timeline/filter-options')
getProjectTimelineFilterOptions(
  @CurrentUser() user: any,
) {
  return this.projectService
    .getProjectTimelineFilterOptions(
      user,
    );
}

@Get('timeline/tracking')
getProjectTimelineTracking(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .getProjectTimelineTracking(
      query,
      user,
    );
}

@Get(
  'timeline/project/:projectId/performance',
)
getProjectTimelinePerformance(
  @Param(
    'projectId',
    ParseIntPipe,
  )
  projectId: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .getProjectTimelinePerformance(
      projectId,
      user,
    );
}

@Post(
  'timeline/:projectId/rules/:ruleId/delay-note',
)
addProjectTimelineDelayNote(
  @Param(
    'projectId',
    ParseIntPipe,
  )
  projectId: number,

  @Param(
    'ruleId',
    ParseIntPipe,
  )
  ruleId: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .addProjectTimelineDelayNote(
      projectId,
      ruleId,
      body,
      user,
    );
}

@Get(
  'timeline/:projectId/rules/:ruleId/delay-notes',
)
getProjectTimelineDelayNotes(
  @Param(
    'projectId',
    ParseIntPipe,
  )
  projectId: number,

  @Param(
    'ruleId',
    ParseIntPipe,
  )
  ruleId: number,
) {
  return this.projectService
    .getProjectTimelineDelayNotes(
      projectId,
      ruleId,
    );
}

@Post(
  'timeline/:projectId/rules/:ruleId/delay-notes/:delayNoteId/proofs',
)
@UseInterceptors(
  FilesInterceptor(
    'files',
    10,
  ),
)
uploadProjectTimelineDelayProofs(
  @UploadedFiles()
  files: any[],

  @Param(
    'projectId',
    ParseIntPipe,
  )
  projectId: number,

  @Param(
    'ruleId',
    ParseIntPipe,
  )
  ruleId: number,

  @Param(
    'delayNoteId',
    ParseIntPipe,
  )
  delayNoteId: number,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .uploadProjectTimelineDelayProofs(
      files,
      projectId,
      ruleId,
      delayNoteId,
      user,
    );
}

@Roles('OWNER')
@Post('timeline/rules')
createProjectTimelineRule(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .createProjectTimelineRule(
      body,
      user,
    );
}

@Roles('OWNER')
@Patch('timeline/rules/:ruleId')
updateProjectTimelineRule(
  @Param(
    'ruleId',
    ParseIntPipe,
  )
  ruleId: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .updateProjectTimelineRule(
      ruleId,
      body,
      user,
    );
}

@Roles('OWNER')
@Patch(
  'timeline/rules/:ruleId/active',
)
setProjectTimelineRuleActiveState(
  @Param(
    'ruleId',
    ParseIntPipe,
  )
  ruleId: number,

  @Body()
  body: {
    isActive: boolean;
  },

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .setProjectTimelineRuleActiveState(
      ruleId,
      body?.isActive === true,
      user,
    );
}

@Get(':id/loan-co-applicants')
getProjectLoanCoApplicants(
  @Param('id') id: string,
) {
  return this.projectService.getProjectLoanCoApplicants(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
)
@Post(':id/loan-co-applicants')
saveProjectLoanCoApplicant(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.saveProjectLoanCoApplicant(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
)
@Patch('loan-co-applicants/:id')
updateProjectLoanCoApplicant(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateProjectLoanCoApplicant(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
)
@Patch('loan-co-applicants/:id/delete')
deleteProjectLoanCoApplicant(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.deleteProjectLoanCoApplicant(
    Number(id),
    user,
  );
}

@Get('subsidy-reminders')
async getSubsidyReminderList(
  @Req() req: any,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
) {
  return this.projectService.getSubsidyReminderList(
    req.user,
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
    },
  );
}

@Get('subsidy-reminders/unread-count')
async getUnreadSubsidyReminderCount(
  @Req() req: any,
) {
  return this.projectService.getUnreadSubsidyReminderCount(
    req.user,
  );
}

@Get('electricity-reminders')
async getElectricityReminderList(
  @Req() req: any,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
) {
  return this.projectService.getElectricityReminderList(
    req.user,
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
    },
  );
}

@Get('electricity-reminders/unread-count')
async getUnreadElectricityReminderCount(
  @Req() req: any,
) {
  return this.projectService.getUnreadElectricityReminderCount(
    req.user,
  );
}

@Get('final-closure-reminders')
async getFinalClosureReminderList(
  @Req() req: any,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
) {
  return this.projectService.getFinalClosureReminderList(
    req.user,
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
    },
  );
}

@Get('final-closure-reminders/unread-count')
async getUnreadFinalClosureReminderCount(
  @Req() req: any,
) {
  return this.projectService.getUnreadFinalClosureReminderCount(
    req.user,
  );
}

@Get('reminders/center-summary')
async getReminderCenterSummary(
  @Req() req: any,
) {
  return this.projectService
    .getReminderCenterSummary(
      req.user,
    );
}

@Post('reminders/mark-read')
async markUnifiedReminderAsRead(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.markUnifiedReminderAsRead(
    body,
    req.user,
  );
}

@Post('reminders/dismiss')
async dismissUnifiedReminderForUser(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.dismissUnifiedReminderForUser(
    body,
    req.user,
  );
}

@Get('payment-reminders')
async getPaymentReminderList(
  @Req() req: any,

  @Query('page')
  page?: string,

  @Query('limit')
  limit?: string,
) {
  return this.projectService.getPaymentReminderList(
    req.user,
    {
      page:
        Number(page || 1),

      limit:
        Number(limit || 20),
    },
  );
}

// ============================================================
// STAFF PROJECT NOTIFICATIONS
// ============================================================

@Get('staff-notifications')
async getStaffNotifications(
  @CurrentUser() user: any,
  @Query('limit') limit?: string,
) {
  return this.projectStaffNotificationService.getMyNotifications(
    Number(user.id),
    Number(limit || 30),
  );
}

@Get('staff-notifications/unread-count')
async getStaffNotificationUnreadCount(
  @CurrentUser() user: any,
) {
  return this.projectStaffNotificationService.getUnreadCount(
    Number(user.id),
  );
}

@Patch('staff-notifications/:id/read')
async markStaffNotificationRead(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectStaffNotificationService.markRead(
    id,
    Number(user.id),
  );
}

@Patch('staff-notifications/actions/read-all')
async markAllStaffNotificationsRead(
  @CurrentUser() user: any,
) {
  return this.projectStaffNotificationService.markAllRead(
    Number(user.id),
  );
}

@Get('payment-reminders/unread-count')
async getUnreadPaymentReminderCount(@Req() req: any) {
  return this.projectService.getUnreadPaymentReminderCount(req.user);
}

@Post('payment-reminders/:installmentId/read')
async markPaymentReminderAsRead(
  @Param('installmentId', ParseIntPipe) installmentId: number,
  @Req() req: any,
) {
  return this.projectService.markPaymentReminderAsRead(
    installmentId,
    req.user,
  );
}

@Post('payment-reminders/:installmentId/dismiss')
async dismissPaymentReminderForUser(
  @Param('installmentId', ParseIntPipe) installmentId: number,
  @Req() req: any,
) {
  return this.projectService.dismissPaymentReminderForUser(
    installmentId,
    req.user,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
)

@Patch('payment-collection/installments/:installmentId/hide')
async hidePaymentInstallment(
  @Param('installmentId', ParseIntPipe) installmentId: number,
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.hidePaymentInstallment(
    installmentId,
    body,
    req.user,
  );
}

@Post(':id/customer-updates')
createCustomerUpdate(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createCustomerUpdate(
    Number(id),
    body,
    user,
  );
}

@Get(':id/customer-updates')
getCustomerUpdates(
  @Param('id') id: string,
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('showHidden') showHidden?: string,
  @Query('customerView') customerView?: string,
  @CurrentUser() user?: any,
) {
  return this.projectService.getCustomerUpdates(
    Number(id),
    {
      page: Number(page || 1),
      limit: Number(limit || 20),
      showHidden: showHidden || 'false',
      customerView: customerView || 'false',
    },
    user,
  );
}

@Patch('customer-updates/:id/hide')
hideCustomerUpdate(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.hideCustomerUpdate(
    Number(id),
    body,
    user,
  );
}

@Patch('customer-updates/:id/restore')
restoreCustomerUpdate(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.restoreCustomerUpdate(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer/catalog')
getDealerCatalog(@Query() query: any) {
  return this.projectService.getDealerCatalog(query);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer/list')
getDealers(@Query() query: any) {
  return this.projectService.getDealers(query);
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Post('dealer/sync-portal')
syncDealersToPortal() {
  return this.projectService.syncDealersToPortal();
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Post('dealer')
createDealer(@Body() body: any) {
  return this.projectService.createDealer(body);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Patch('dealer-order/:id/referral')
updateDealerOrderReferral(
  @Param('id', ParseIntPipe)
  id: number,

  @Body()
  body: any,
) {
  return this.projectService
    .updateDealerOrderReferral(
      id,
      body,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Post('dealer-order')
createDealerOrder(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createDealerOrder(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer-orders')
getDealerOrders(@Query() query: any) {
  return this.projectService.getDealerOrders(query);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer-order/:id')
getDealerOrderById(@Param('id') id: string) {
  return this.projectService.getDealerOrderById(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Patch('dealer-order/:id/status')
updateDealerOrderStatus(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateDealerOrderStatus(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Post('dealer-payment')
addDealerOrderPayment(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.addDealerOrderPayment(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Post('dealer-comment')
addDealerOrderComment(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.addDealerOrderComment(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer-analytics')
getDealerAnalytics() {
  return this.projectService.getDealerAnalytics();
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
  'MEETING_MANAGER',
)
@Patch('dealer-order/:id/hide')
hideDealerOrder(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.hideDealerOrder(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
  'MEETING_MANAGER',
)
@Patch('dealer-order/:id/restore')
restoreDealerOrder(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.restoreDealerOrder(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Post('dealer-order/:id/proforma-invoice')
createDealerOrderProformaInvoice(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createDealerOrderProformaInvoice(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Post('dealer-order/:id/final-invoice')
createDealerOrderFinalInvoice(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createDealerOrderFinalInvoice(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer-order/:id/invoices')
getDealerOrderInvoices(
  @Param('id') id: string,
) {
  return this.projectService.getDealerOrderInvoices(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Post('dealer-order/:id/documents/upload')
@UseInterceptors(
  FileInterceptor(
    'file',
    {
      limits: {
        fileSize:
          10 * 1024 * 1024,
      },
    },
  ),
)
uploadDealerOrderDocument(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @UploadedFile()
  file: any,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .uploadDealerOrderDocument(
      file,
      {
        ...body,

        /*
         * Order ID always comes from route.
         * Never trust a second order ID
         * supplied by frontend body.
         */
        dealerOrderId:
          id,
      },
      user,
      'CRM',
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Get('dealer-order/:id/documents')
getDealerOrderDocuments(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Query()
  query: any,
) {
  return this.projectService
    .listDealerOrderDocuments(
      id,
      query,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Get(
  'dealer-order-documents/suggestions',
)
getDealerOrderDocumentSuggestions(
  @Query()
  query: any,
) {
  return this.projectService
    .getDealerOrderDocumentSuggestions(
      query,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Patch(
  'dealer-order-documents/:id',
)
updateDealerOrderDocumentMetadata(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .updateDealerOrderDocumentMetadata(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
  'MEETING_MANAGER',
)
@Patch(
  'dealer-order-documents/:id/hide',
)
hideDealerOrderDocument(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .hideDealerOrderDocument(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
  'MEETING_MANAGER',
)
@Patch(
  'dealer-order-documents/:id/restore',
)
restoreDealerOrderDocument(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: any,

  @CurrentUser()
  user: any,
) {
  return this.projectService
    .restoreDealerOrderDocument(
      id,
      body,
      user,
    );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
)
@Get('tax-invoices/register')
getEpcCustomerInvoiceRegister(
  @Query() query: any,
) {
  return this.projectService.getEpcCustomerInvoiceRegister(
    query,
  );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
)
@Get('tax-invoices/creators')
getEpcCustomerInvoiceCreators() {
  return this.projectService.getEpcCustomerInvoiceCreators();
}


@Roles(
  'OWNER',
  'SUBSIDY_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get(':id/epc-customer-invoice')
getOrCreateEpcCustomerInvoiceDraft(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getOrCreateEpcCustomerInvoiceDraft(
    Number(id),
    user,
  );
}

@Roles(
  'OWNER',
  'SUBSIDY_MANAGER',
  'ACCOUNT_MANAGER',
)
@Patch('epc-customer-invoice/:invoiceId')
saveEpcCustomerInvoice(
  @Param('invoiceId') invoiceId: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.saveEpcCustomerInvoice(
    Number(invoiceId),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'ACCOUNT_MANAGER',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
)
@Get('epc-customer-invoice/:invoiceId/pdf')
generateEpcCustomerInvoicePdf(
  @Param('invoiceId') invoiceId: string,
  @Res() res: Response,
  @CurrentUser() user: any,
) {
  return this.projectService.generateEpcCustomerInvoicePdf(
    Number(invoiceId),
    res,
  );
}

@Roles(
  'OWNER',
)
@Patch(
  'tax-invoices/:id/hide',
)
hideTaxInvoice(
  @Param('id')
  id: string,
) {
  return this.projectService.hideEpcCustomerInvoice(
    Number(id),
  );
}

@Roles(
  'OWNER',
)
@Patch(
  'tax-invoices/:id/restore',
)
restoreTaxInvoice(
  @Param('id')
  id: string,
) {
  return this.projectService.restoreEpcCustomerInvoice(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Post('dealer-notification')
createDealerNotification(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createDealerNotification(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer-notifications')
getDealerNotifications(@Query() query: any) {
  return this.projectService.getDealerNotifications(
    query,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Patch('dealer-notification/:id/read')
markDealerNotificationRead(
  @Param('id') id: string,
) {
  return this.projectService.markDealerNotificationRead(
    Number(id),
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Post('dealer-monthly-requirement')
createDealerMonthlyRequirement(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createDealerMonthlyRequirement(
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer-monthly-requirements')
getDealerMonthlyRequirements(@Query() query: any) {
  return this.projectService.getDealerMonthlyRequirements(
    query,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
  'MEETING_MANAGER',
)
@Patch('dealer-monthly-requirement/:id/hide')
hideDealerMonthlyRequirement(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.hideDealerMonthlyRequirement(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
  'MEETING_MANAGER',
)
@Patch('dealer-monthly-requirement/:id/restore')
restoreDealerMonthlyRequirement(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.restoreDealerMonthlyRequirement(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'STOCK_MANAGER',
)
@Get('dealer-credit-reminders')
getDealerCreditReminders() {
  return this.projectService.getDealerCreditReminders();
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
  'TRADING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
  'MEETING_MANAGER',
  'STOCK_MANAGER',
)
@Get('dealer-ledger-history')
getDealerLedgerHistory(@Query() query: any) {
  return this.projectService.getDealerLedgerHistory(
    query,
  );
}

@Post('dealer-payment-receipt/upload')
@UseInterceptors(FilesInterceptor('files', 1))
async uploadDealerPaymentReceipt(
  @UploadedFiles() files: any[],
) {
  const file = files?.[0];

  return this.projectService.uploadDealerPaymentReceipt(file);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Post('trading-meeting')
createTradingMeeting(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createTradingMeeting(body, user);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Get('trading-meetings')
getTradingMeetings(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService.getTradingMeetings(query, user);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Get('trading-meeting-analytics')
getTradingMeetingAnalytics(@CurrentUser() user: any) {
  return this.projectService.getTradingMeetingAnalytics(user);
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Get('trading-meeting/:id')
getTradingMeetingDetail(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getTradingMeetingDetail(
    Number(id),
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Patch('trading-meeting/:id/status')
updateTradingMeetingStatus(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateTradingMeetingStatus(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Patch('trading-meeting/:id/hide')
hideTradingMeeting(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.hideTradingMeeting(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Patch('trading-meeting/:id/restore')
restoreTradingMeeting(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.restoreTradingMeeting(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Post('trading-meeting/:id/followup')
createTradingMeetingFollowup(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createTradingMeetingFollowup(
    Number(id),
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD',
)
@Get('trading-meeting/:id/followups')
getTradingMeetingFollowups(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getTradingMeetingFollowups(
    Number(id),
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'TRADING_MANAGER',
  'MEETING_MANAGER',
  'TRADING_HEAD', 'MARKETING_HEAD'
)
@Get('trading-meeting/:id/convert-data')
getTradingMeetingConversionData(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.getTradingMeetingConversionData(
    Number(id),
    user,
  );
}

@Roles('SOLAR_FRANCHISE')
@Post('franchise-payout-request')
createFranchisePayoutRequest(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.createFranchisePayoutRequest(
    body,
    user,
  );
}

@Roles('SOLAR_FRANCHISE')
@Get('franchise-payout-request/my')
getMyFranchisePayoutRequests(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService.getMyFranchisePayoutRequests(
    user,
    query,
  );
}

@Roles('OWNER', 'ACCOUNT_MANAGER', 'PAYMENT_MANAGER')
@Get('franchise-payout-request')
getFranchisePayoutRequests(@Query() query: any) {
  return this.projectService.getFranchisePayoutRequests(query);
}

@Roles('OWNER', 'ACCOUNT_MANAGER', 'PAYMENT_MANAGER')
@Patch('franchise-payout-request/:id/status')
updateFranchisePayoutRequestStatus(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.updateFranchisePayoutRequestStatus(
    id,
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Get('stock/dashboard')
getStockDashboard(@CurrentUser() user: any) {
  return this.projectService.getStockDashboard(user);
}


@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
)
@Post('stock/dealer-order/bulk-issue')
bulkIssueDealerOrderStock(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.bulkIssueDealerOrderStock(
    body,
    user,
  );
}

@Patch(':id/hide')
hideProject(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.hideProject(id, body, user);
}

@Get('hidden/list')
getHiddenProjects(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService.getHiddenProjects(
    user,
    query,
  );
}

@Patch(':id/restore')
restoreProject(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.restoreProject(id, body, user);
}

@Roles('OWNER', 'MARKETING_HEAD', 'PROJECT_MANAGER')

@Patch(':id/complete')
completeProject(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.completeProject(
    id,
    body,
    user,
  );
}

@Roles('OWNER', 'MARKETING_HEAD', 'PROJECT_MANAGER')
@Patch(':id/move-status')
moveProjectStatus(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.moveProjectStatus(
    id,
    body,
    user,
  );
}

@Post('global-document-vault/upload')
@UseInterceptors(FileInterceptor('file'))
uploadGlobalDocumentVaultFile(
  @UploadedFile() file: any,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .uploadGlobalDocumentVaultFile(
      file,
      body,
      user,
    );
}

@Get('global-document-vault')
listGlobalDocumentVault(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .listGlobalDocumentVault(
      query,
      user,
    );
}

@Get('global-document-vault/suggestions')
getGlobalDocumentVaultSuggestions(
  @Query() query: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .getGlobalDocumentVaultSuggestions(
      query,
      user,
    );
}

@Patch('global-document-vault/:id')
updateGlobalDocumentVaultItem(
  @Param('id', ParseIntPipe)
  id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .updateGlobalDocumentVaultItem(
      id,
      body,
      user,
    );
}

@Patch('global-document-vault/:id/hide')
hideGlobalDocumentVaultItem(
  @Param('id', ParseIntPipe)
  id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .hideGlobalDocumentVaultItem(
      id,
      body,
      user,
    );
}

@Patch('global-document-vault/:id/restore')
restoreGlobalDocumentVaultItem(
  @Param('id', ParseIntPipe)
  id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService
    .restoreGlobalDocumentVaultItem(
      id,
      body,
      user,
    );
}

@Roles('OWNER', 'MARKETING_HEAD', 'PROJECT_MANAGER')
@Patch(':id/cancel')
cancelProject(
  @Param('id', ParseIntPipe) id: number,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.cancelProject(
    id,
    body,
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'SUBSIDY_MANAGER',
)
@Post('stock/adjust')
adjustStock(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.adjustStock(body, user);
}

@Post('stock/reserve')
reserveProjectStock(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.reserveProjectStock(
    body,
    req.user,
  );
}

@Post('stock/release-reserved')
releaseReservedProjectStock(
  @Body() body: any,
  @Req() req: any,
) {
  return this.projectService.releaseReservedProjectStock(
    body,
    req.user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'ACCOUNT_MANAGER', 'STOCK_MANAGER', 'SUBSIDY_MANAGER',)
@Patch('material-requests/:id/approve-stock')
approveMaterialRequestForStock(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.approveMaterialRequestForStock(
    Number(id),
    user,
  );
}

@Roles(
  'OWNER',
  'PROJECT_MANAGER',
  'ACCOUNT_MANAGER',
)
@Get('profitability/summary')
getProjectProfitabilitySummary(
  @Query('fromDate') fromDate: string,
  @Query('toDate') toDate: string,
  @Req() req: any,
  @Query('category')
  category?: 'ALL' | 'COMPLETED' | 'RUNNING',
  @Query('completionCondition')
  completionCondition?: 'STATUS' | 'PAYMENT' | 'BOTH',
) {
  return this.projectService
    .getProjectProfitabilitySummary(
      {
        fromDate,
        toDate,
        category,
        completionCondition,
      },
      req.user,
    );
}

@Get(':id/edit-history')
getProjectEditHistory(
  @Param('id', ParseIntPipe) id: number,
) {
  return this.projectService.getProjectEditHistory(id);
}

@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Get('customer-confirmations')
listCustomerConfirmations(
  @Query('page') page?: string,
  @Query('limit') limit?: string,
  @Query('status') status?: string,
  @Query('search') search?: string,
) {
  return this.projectService.listCustomerConfirmations(
    page ? Number(page) : 1,
    limit ? Number(limit) : 20,
    status,
    search,
  );
}

  @Get(':id')
  findOne(
  @Param('id') id: string,
  @CurrentUser() user: any,
){
    return this.projectService.findOne(
  Number(id),
  user,
);
  }

  @Post('documents/upload')
@UseInterceptors(
  FilesInterceptor('files', 20, {
    limits: {
      fileSize: 30 * 1024 * 1024,
    },
  }),
)
uploadProjectDocument(
  @UploadedFiles() files: any[],
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.uploadProjectDocuments(
  files,
  body,
  user,
);
}

@Patch(':id/location')
updateProjectLocation(
  @Param(
    'id',
    ParseIntPipe,
  )
  id: number,

  @Body()
  body: {
    address?: string;
    gpsAddress?: string;
    gpsLatitude?: number | string;
    gpsLongitude?: number | string;
  },

  @CurrentUser()
  user: any,
) {
  return this.projectService.updateProjectLocation(
    id,
    body,
    user,
  );
}

  @Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'SOLAR_STORE',
)
@Patch(':id')
update(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.update(
    Number(id),
    body,
    user,
  );
}



@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Get(':id/customer-confirmation')
getCustomerConfirmationDetails(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.getCustomerConfirmationDetails(
    id,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Post(':id/customer-confirmation/retry-failed-initial')
retryFailedInitialCustomerConfirmation(
  @Param('id', ParseIntPipe) id: number,
  @CurrentUser() user: any,
) {
  return this.projectService.retryFailedInitialCustomerConfirmation(
    id,
    user,
  );
}

@Roles('OWNER', 'PROJECT_MANAGER', 'CUSTOMER_MANAGER')
@Post(':id/customer-confirmation/resend')
resendCustomerConfirmation(
  @Param('id') id: string,
  @CurrentUser() user: any,
) {
  return this.projectService.resendCustomerConfirmation(
    Number(id),
    user,
  );
}

  @Post('document')
  addDocument(@Body() body: any) {
    return this.projectService.addDocument(body);
  }

  @Post('comment')
addComment(
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.addComment(body, user);
}

  @Get(':id/comments')
getComments(
  @Param('id') id: string,
  @Query('department') department?: string,
) {
  return this.projectService.getProjectComments(
    Number(id),
    department,
  );
}

@Roles(
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
)
@Patch(':id/project-manager-approval')
projectManagerApproval(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.projectManagerApproval(
    Number(id),
    body,
    user,
  );
}

@Roles('OWNER', 'MARKETING_HEAD')

  @Patch(':id/marketing-head-approval')
marketingHeadApproval(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.marketingHeadApproval(
    Number(id),
    body,
    user,
  );
}

  @Roles('OWNER')

  @Patch(':id/owner-approval')
ownerApproval(
  @Param('id') id: string,
  @Body() body: any,
  @CurrentUser() user: any,
) {
  return this.projectService.ownerApproval(
    Number(id),
    body,
    user,
  );
}
}