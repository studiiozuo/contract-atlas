<?php
/**
 * Inquiry form module.
 *
 * @package zuo-universe
 */

defined( 'ABSPATH' ) || exit;
zuo_inquiry_form( (string) ( $args['path'] ?? 'hire' ), (string) ( $args['context'] ?? 'module' ) );
