import { Request } from "express";

export const getRequestPath = (req: Request) => req.baseUrl + req.path;
