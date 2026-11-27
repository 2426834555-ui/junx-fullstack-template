import { Module } from '@nestjs/common';
import { WorkspaceAuditModule } from '../../common/workspace-audit';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { WorkspaceAccessGuard } from './workspace-access.guard';
import { WorkspaceAccessService } from './workspace-access.service';
import { WorkspaceSystemController } from './workspace-system.controller';
import { WorkspaceSystemService } from './workspace-system.service';

@Module({
  imports: [WorkspaceAuditModule],
  controllers: [AdminController, WorkspaceSystemController],
  providers: [AdminService, WorkspaceAccessGuard, WorkspaceAccessService, WorkspaceSystemService],
  exports: [AdminService],
})
export class AdminModule {}
